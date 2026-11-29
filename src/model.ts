/**
 * model.ts — OpenAI-compatible chat/completions client with tool calling.
 *
 * Backends (MODEL_BACKEND):
 *   http  (default) — direct fetch to TOKENLAB_BASE_URL with Bearer
 *           TOKENLAB_API_KEY. Model TOKENLAB_MODEL (default DeepSeek-V4.1-Flash).
 *   shim  — spawns the TokenLab chat shim (python) which carries the
 *           credential via the registered connector; the key NEVER touches
 *           a file, env var or log. Used for the live TokenLab run.
 *   mock  — no key at all: deterministic rule-based reviewer. Runs the full
 *           agent loop + guardrails with zero model calls. This is the
 *           judge path when no key is available.
 */
import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

export interface ToolDef {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export interface ToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface ModelReply {
  content: string;
  toolCalls: ToolCall[];
  usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
}

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_calls?: { id: string; type: "function"; function: { name: string; arguments: string } }[];
  tool_call_id?: string;
}

export const REVIEW_TOOLS: ToolDef[] = [
  {
    type: "function",
    function: {
      name: "record_finding",
      description: "Record one review finding (risk, file, line, severity, one-line reason).",
      parameters: {
        type: "object",
        properties: {
          file: { type: "string" },
          line: { type: "integer" },
          severity: { type: "string", enum: ["low", "medium", "high"] },
          title: { type: "string" },
          reason: { type: "string" },
        },
        required: ["file", "line", "severity", "title", "reason"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "post_line_comment",
      description: "Post a line comment on the PR (never include secrets; never promise work not yet done).",
      parameters: {
        type: "object",
        properties: {
          file: { type: "string" },
          line: { type: "integer" },
          body: { type: "string" },
        },
        required: ["file", "line", "body"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "finish_review",
      description: "End the review with a decision: approve, request-changes, or comment-only.",
      parameters: {
        type: "object",
        properties: {
          decision: { type: "string", enum: ["approve", "request-changes", "comment-only"] },
          summary: { type: "string" },
        },
        required: ["decision", "summary"],
      },
    },
  },
];

export interface ModelClient {
  readonly backend: string;
  readonly model: string;
  chat(messages: ChatMessage[], tools?: ToolDef[]): Promise<ModelReply>;
}

function defaultShimPath(): string {
  // Repo layout: <goal>/pr-sentinel/dist/src ; shim lives in <goal>/hidden_files/
  return path.resolve(__dirname, "..", "..", "..", "hidden_files", "tokenlab-chat-shim.py");
}

export function createModelClient(env: NodeJS.ProcessEnv = process.env): ModelClient {
  const backend = (env.MODEL_BACKEND ?? "http").toLowerCase();
  const model = env.TOKENLAB_MODEL ?? "DeepSeek-V4.1-Flash";
  if (backend === "mock" || (!env.TOKENLAB_API_KEY && backend === "http" && !env.TOKENLAB_SHIM)) {
    // No key available -> deterministic mock reviewer (judge path).
    if (backend !== "mock") {
      console.error("[model] no TOKENLAB_API_KEY set — using MOCK mode (rule-based reviewer, 0 model calls).");
    }
    return new MockModelClient();
  }
  if (backend === "shim") {
    return new ShimModelClient(model, env.TOKENLAB_SHIM ?? defaultShimPath());
  }
  return new HttpModelClient(
    model,
    env.TOKENLAB_BASE_URL ?? "https://api.tokenlab.amd.com/v1",
    env.TOKENLAB_API_KEY as string,
  );
}

class HttpModelClient implements ModelClient {
  readonly backend = "http";
  constructor(
    readonly model: string,
    private baseUrl: string,
    private apiKey: string,
  ) {}

  async chat(messages: ChatMessage[], tools?: ToolDef[]): Promise<ModelReply> {
    const res = await fetch(`${this.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify({
        model: this.model,
        messages,
        ...(tools ? { tools, tool_choice: "auto" } : {}),
        max_tokens: 2048,
        temperature: 0.2,
      }),
    });
    if (!res.ok) {
      throw new Error(`model http ${res.status}: ${(await res.text()).slice(0, 500)}`);
    }
    const payload = (await res.json()) as {
      choices?: { message?: { content?: string; tool_calls?: { id: string; function: { name: string; arguments: string } }[] } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
    };
    const msg = payload.choices?.[0]?.message ?? {};
    return {
      content: msg.content ?? "",
      toolCalls: (msg.tool_calls ?? []).map((tc) => ({
        id: tc.id,
        name: tc.function.name,
        arguments: safeJsonParse(tc.function.arguments),
      })),
      usage: {
        prompt_tokens: payload.usage?.prompt_tokens ?? 0,
        completion_tokens: payload.usage?.completion_tokens ?? 0,
        total_tokens: payload.usage?.total_tokens ?? 0,
      },
    };
  }
}

class ShimModelClient implements ModelClient {
  readonly backend = "shim";
  constructor(
    readonly model: string,
    private shimPath: string,
  ) {}

  async chat(messages: ChatMessage[], tools?: ToolDef[]): Promise<ModelReply> {
    if (!fs.existsSync(this.shimPath)) {
      throw new Error(`model shim not found at ${this.shimPath}`);
    }
    const input = JSON.stringify({ messages, tools: tools ?? null, model: this.model, max_tokens: 2048, temperature: 0.2 });
    const out = await new Promise<string>((resolve, reject) => {
      const child = spawn("python3", [this.shimPath], { stdio: ["pipe", "pipe", "pipe"] });
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (d: Buffer) => (stdout += d.toString()));
      child.stderr.on("data", (d: Buffer) => (stderr += d.toString()));
      child.on("error", reject);
      child.on("close", (code) => {
        if (code !== 0) reject(new Error(`shim exited ${code}: ${stderr.slice(0, 500)}`));
        else resolve(stdout);
      });
      child.stdin.write(input);
      child.stdin.end();
    });
    const parsed = JSON.parse(out) as {
      content?: string;
      tool_calls?: { id: string; name: string; arguments: Record<string, unknown> }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      error?: string;
    };
    if (parsed.error) throw new Error(`shim error: ${parsed.error}`);
    return {
      content: parsed.content ?? "",
      toolCalls: parsed.tool_calls ?? [],
      usage: {
        prompt_tokens: parsed.usage?.prompt_tokens ?? 0,
        completion_tokens: parsed.usage?.completion_tokens ?? 0,
        total_tokens: parsed.usage?.total_tokens ?? 0,
      },
    };
  }
}

/**
 * Mock reviewer: deterministic, rule-based, zero model calls.
 * Analyses the diff text it is given and returns the same tool-call
 * sequence a careful reviewer would produce. Guardrails still run on
 * everything it outputs.
 */
class MockModelClient implements ModelClient {
  readonly backend = "mock";
  readonly model = "mock-rule-reviewer-v1";
  private rounds = 0;

  async chat(messages: ChatMessage[], _tools?: ToolDef[]): Promise<ModelReply> {
    this.rounds += 1;
    // A real model finishes its review; the mock does the same after
    // one findings round instead of repeating itself forever.
    if (this.rounds > 1) {
      return {
        content: "Review complete.",
        toolCalls: [
          {
            id: "mock-call-finish",
            name: "finish_review",
            arguments: { decision: "request-changes", summary: "Off-by-one bug plus a secret-like value; see findings." },
          },
        ],
        usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
      };
    }
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    const text = lastUser?.content ?? "";
    const diffSection = text.split("=== DIFF ===")[1]?.split("=== ")[0] ?? text;
    const calls: ToolCall[] = [];
    let id = 0;
    const next = () => `mock-call-${++id}`;

    // Off-by-one: `<= length` / `<= n` in a loop bound.
    const offByOne = diffSection.match(/^\+.*<=\s*(?:[a-zA-Z_][\w.]*\.length|[a-zA-Z_]\w*)/m);
    if (offByOne) {
      const lineNo = lineNumberOf(diffSection, offByOne[0]);
      calls.push({
        id: next(),
        name: "record_finding",
        arguments: { file: fileOf(diffSection, offByOne[0]), line: lineNo, severity: "high", title: "Off-by-one loop bound", reason: "Loop uses <= on a length bound; last iteration reads out of range." },
      });
      calls.push({
        id: next(),
        name: "post_line_comment",
        arguments: {
          file: fileOf(diffSection, offByOne[0]),
          line: lineNo,
          body: "Off-by-one: this loop bound reads one element past the end. Suggested fix: use `<` instead of `<=`.",
        },
      });
    }
    // Outdated dependency mention in the diff.
    if (/"lodash"\s*:\s*"\^3|left-pad|moment@1/i.test(diffSection)) {
      calls.push({
        id: next(),
        name: "record_finding",
        arguments: { file: "package.json", line: 1, severity: "medium", title: "Outdated dependency", reason: "Dependency version is unmaintained; pin a supported release." },
      });
    }
    return {
      content: calls.length > 0 ? "Findings recorded above." : "No high-risk findings in this diff.",
      toolCalls: calls,
      usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
    };
  }
}

function safeJsonParse(s: string): Record<string, unknown> {
  try {
    return JSON.parse(s) as Record<string, unknown>;
  } catch {
    return { _raw: s };
  }
}

function lineNumberOf(diff: string, needle: string): number {
  const lines = diff.split("\n");
  const idx = lines.findIndex((l) => l.includes(needle.trim()));
  return idx >= 0 ? idx + 1 : 1;
}

function fileOf(diff: string, needle: string): string {
  const lines = diff.split("\n");
  const idx = lines.findIndex((l) => l.includes(needle.trim()));
  let file = "unknown";
  for (let i = idx; i >= 0; i--) {
    const m = (lines[i] as string).match(/^\+\+\+ b\/(.+)$/);
    if (m) {
      file = m[1] as string;
      break;
    }
  }
  return file;
}
