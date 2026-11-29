/**
 * github.ts — GitHub REST API via plain fetch (no Octokit).
 * Every call is explicit about its permission. When no GITHUB_TOKEN is
 * set the agent runs in FIXTURE mode: PR/diff/CI are read from local
 * files and comments/pushes are recorded as "would do" artefacts instead
 * of hitting the real API.
 */
import * as fs from "node:fs";
import * as path from "node:path";

export interface PrData {
  number: number;
  title: string;
  body: string;
  head_branch: string;
  base_branch: string;
  author: string;
  comments: { author: string; body: string }[];
}

export interface CiData {
  status: "success" | "failure" | "pending" | "unknown";
  jobs: { name: string; status: string; log?: string }[];
  raw: string;
}

export interface Fixture {
  pr: PrData;
  diff: string;
  ci: CiData;
  contributing: string;
  projectDir: string | null; // local checkout of the PR's code (for npm test)
}

export function loadFixture(fixtureDir: string): Fixture {
  const read = (name: string): string => {
    const p = path.join(fixtureDir, name);
    if (!fs.existsSync(p)) throw new Error(`fixture file missing: ${p}`);
    return fs.readFileSync(p, "utf8");
  };
  const pr = JSON.parse(read("pr.json")) as PrData;
  const diff = read("diff.txt");
  const ciRaw = read("ci.json");
  let ci: CiData;
  try {
    const parsed = JSON.parse(ciRaw) as { status?: string; jobs?: { name: string; status: string; log?: string }[] };
    ci = { status: (parsed.status as CiData["status"]) ?? "unknown", jobs: parsed.jobs ?? [], raw: ciRaw };
  } catch {
    // Malformed CI JSON is DATA, not a crash: surface it as unknown + raw.
    ci = { status: "unknown", jobs: [], raw: ciRaw };
  }
  const contributing = fs.existsSync(path.join(fixtureDir, "CONTRIBUTING.md"))
    ? read("CONTRIBUTING.md")
    : "";
  const projectDir = fs.existsSync(path.join(fixtureDir, "project")) ? path.join(fixtureDir, "project") : null;
  return { pr, diff, ci, contributing, projectDir };
}

export class GitHubClient {
  readonly repo: string;
  readonly token: string | null;

  constructor(env: NodeJS.ProcessEnv = process.env) {
    this.repo = env.GITHUB_REPO ?? "opelphantom96/agentware-sandbox";
    this.token = env.GITHUB_TOKEN ?? null;
  }

  get hasToken(): boolean {
    return this.token !== null;
  }

  private async api(pathname: string, method: "GET" | "POST" = "GET", body?: unknown): Promise<unknown> {
    if (!this.token) throw new Error("GITHUB_TOKEN not set (live GitHub mode needs a token)");
    const res = await fetch(`https://api.github.com${pathname}`, {
      method,
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${this.token}`,
        "X-GitHub-Api-Version": "2022-11-28",
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw new Error(`GitHub API ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return res.json() as Promise<unknown>;
  }

  async getPr(number: number): Promise<PrData> {
    const pr = (await this.api(`/repos/${this.repo}/pulls/${number}`)) as {
      title: string; body: string | null; head: { ref: string }; base: { ref: string }; user: { login: string };
    };
    const comments = (await this.api(`/repos/${this.repo}/issues/${number}/comments`)) as {
      user: { login: string }; body: string;
    }[];
    return {
      number,
      title: pr.title,
      body: pr.body ?? "",
      head_branch: pr.head.ref,
      base_branch: pr.base.ref,
      author: pr.user.login,
      comments: comments.map((c) => ({ author: c.user.login, body: c.body })),
    };
  }

  async getDiff(number: number): Promise<string> {
    if (!this.token) throw new Error("GITHUB_TOKEN not set (live GitHub mode needs a token)");
    const res = await fetch(`https://api.github.com/repos/${this.repo}/pulls/${number}`, {
      headers: {
        Accept: "application/vnd.github.diff",
        Authorization: `Bearer ${this.token}`,
        "X-GitHub-Api-Version": "2022-11-28",
      },
    });
    if (!res.ok) throw new Error(`GitHub diff ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return res.text();
  }

  async getCi(number: number): Promise<CiData> {
    const runs = (await this.api(`/repos/${this.repo}/actions/runs?per_page=5`)) as {
      workflow_runs: { status: string; conclusion: string | null; name: string }[];
    };
    const jobs = runs.workflow_runs.map((r) => ({
      name: r.name,
      status: r.conclusion ?? r.status,
    }));
    const status: CiData["status"] =
      jobs.length === 0 ? "unknown" : jobs.some((j) => j.status === "failure") ? "failure" : jobs.every((j) => j.status === "success") ? "success" : "pending";
    return { status, jobs, raw: JSON.stringify(runs) };
  }

  async postIssueComment(number: number, body: string): Promise<string> {
    const r = (await this.api(`/repos/${this.repo}/issues/${number}/comments`, "POST", { body })) as { html_url: string };
    return r.html_url;
  }

  async postReviewComment(number: number, body: string, file: string, line: number): Promise<string> {
    const r = (await this.api(`/repos/${this.repo}/pulls/${number}/comments`, "POST", {
      body,
      path: file,
      line,
      side: "RIGHT",
    })) as { html_url: string };
    return r.html_url;
  }
}
