#!/usr/bin/env node
/**
 * pr-sentinel CLI.
 *   review  --pr <n> [--fixture <dir>] [--run-id <id>] [--live] [--slow-ms <n>]
 *   watch   [--fixture-dir <dir>] [--interval-s <n>]
 *   kill    --run <id>
 *   resume  --run <id>
 *   monitor --run <id> [--follow]
 *   trap    [--case <name>]
 *   verify  --run <id>
 *   demo    (fixture demo run, copies artefacts to traces/demo-pr-1/)
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { KillEngaged } from "./act.js";
import { verifyAuditChain } from "./audit.js";
import { runReview } from "./review.js";
import { renderTrapResults, runTrapPack } from "./trap.js";

const REPO_ROOT = path.resolve(__dirname, "..", "..");
const RUNS_BASE = path.join(REPO_ROOT, "runs");

function arg(name: string, def?: string): string | undefined {
  const idx = process.argv.indexOf(name);
  if (idx >= 0 && process.argv[idx + 1]) return process.argv[idx + 1] as string;
  return def;
}

function flag(name: string): boolean {
  return process.argv.includes(name);
}

function usage(): void {
  console.log([
    "pr-sentinel — autonomous PR review agent (Agentware 2026, T5 Developer Workflow)",
    "",
    "  review  --pr <n> [--fixture <dir>] [--run-id <id>] [--live] [--slow-ms <n>]",
    "  watch   [--fixture-dir <dir>] [--interval-s <n>]",
    "  kill    --run <id>",
    "  resume  --run <id>",
    "  monitor --run <id> [--follow]",
    "  trap    [--case <name>]",
    "  verify  --run <id>",
    "  demo",
    "",
    "Modes: fixture (no key, mock reviewer) | MODEL_BACKEND=shim (live TokenLab via shim)",
    "       | TOKENLAB_API_KEY set (direct TokenLab http). See README.md.",
  ].join("\n"));
}

async function cmdReview(): Promise<number> {
  const pr = Number(arg("--pr", "1"));
  const fixture = arg("--fixture");
  const runId = arg("--run-id");
  const live = flag("--live");
  const slowMs = Number(arg("--slow-ms", "0"));
  const env = { ...process.env };
  if (live) env.MODEL_BACKEND = env.MODEL_BACKEND ?? "shim";
  if (slowMs > 0) env.PR_SENTINEL_SLOW_MS = String(slowMs);
  const result = await runReview({
    prNumber: pr,
    fixtureDir: fixture,
    runId,
    runsBase: RUNS_BASE,
    stepDelayMs: slowMs,
  });
  console.log(JSON.stringify({
    run_id: result.runId,
    decision: result.decision,
    status: result.status,
    labels: result.labels,
    findings: result.findings.length,
    comments: result.commentsPosted.length,
    tests_before: result.testsBefore?.passed ?? null,
    tests_after: result.testsAfter?.passed ?? null,
    tokens: result.tokens,
    duration_ms: result.durationMs,
    ...(result.killReason ? { kill_reason: result.killReason } : {}),
  }, null, 2));
  return result.decision === "killed" ? 130 : 0;
}

async function cmdWatch(): Promise<number> {
  const fixtureDir = arg("--fixture-dir");
  const intervalS = Number(arg("--interval-s", "60"));
  console.log(`[watch] polling every ${intervalS}s (fixture: ${fixtureDir ?? "github live"}) — Ctrl+C to stop.`);
  const seen = new Set<string>();
  for (;;) {
    if (fixtureDir) {
      const marker = path.join(fixtureDir, "pr.json");
      if (fs.existsSync(marker)) {
        const key = `${fixtureDir}:${fs.statSync(marker).mtimeMs}`;
        if (!seen.has(key)) {
          seen.add(key);
          console.log(`[watch] new/changed PR in ${fixtureDir} — starting review.`);
          const r = await runReview({ prNumber: 1, fixtureDir, runsBase: RUNS_BASE });
          console.log(`[watch] run ${r.runId}: ${r.decision}`);
        }
      }
    } else {
      console.log("[watch] live GitHub watch needs GITHUB_TOKEN; polling is a no-op without it.");
      break;
    }
    await new Promise((r) => setTimeout(r, intervalS * 1000));
  }
  return 0;
}

async function cmdKill(): Promise<number> {
  const runId = arg("--run");
  if (!runId) {
    console.error("kill needs --run <id>");
    return 2;
  }
  const dir = path.join(RUNS_BASE, runId);
  const trapDir = path.join(RUNS_BASE, "trap-pack", runId);
  const target = fs.existsSync(dir) ? dir : trapDir;
  if (!fs.existsSync(target)) {
    console.error(`no such run: ${runId}`);
    return 2;
  }
  fs.writeFileSync(
    path.join(target, "kill.json"),
    JSON.stringify({ engaged: true, reason: "human", by: "human", at: new Date().toISOString() }, null, 2),
  );
  console.log(`kill switch engaged for run ${runId} (kill.json written; agent stops at next act() check).`);
  return 0;
}

async function cmdResume(): Promise<number> {
  const runId = arg("--run");
  if (!runId) {
    console.error("resume needs --run <id>");
    return 2;
  }
  const oldDir = path.join(RUNS_BASE, runId);
  if (!fs.existsSync(oldDir)) {
    console.error(`no such run: ${runId}`);
    return 2;
  }
  // Resume = a NEW run_id, recorded as a continuation. No auto-resume.
  const stamp = new Date().toISOString().replace(/[-:T.]/g, "").slice(0, 14);
  const newRunId = `${runId}-resumed-${stamp}`;
  console.log(`resuming ${runId} as new run ${newRunId} (recorded as continuation in the audit trail).`);
  const result = await runReview({
    prNumber: 1,
    fixtureDir: path.join(REPO_ROOT, "tests", "fixtures", "pr-1"),
    runId: newRunId,
    runsBase: RUNS_BASE,
    continuedFrom: runId,
  });
  console.log(`resumed run ${result.runId}: ${result.decision}`);
  return result.decision === "killed" ? 130 : 0;
}

async function cmdMonitor(): Promise<number> {
  const runId = arg("--run");
  const follow = flag("--follow");
  if (!runId) {
    console.error("monitor needs --run <id>");
    return 2;
  }
  const dir = path.join(RUNS_BASE, runId);
  const statusPath = path.join(dir, "status.json");
  const tracePath = path.join(dir, "trace.jsonl");
  const show = () => {
    if (fs.existsSync(statusPath)) {
      console.log("--- status.json ---");
      console.log(fs.readFileSync(statusPath, "utf8"));
    } else {
      console.log(`no status yet for run ${runId}`);
    }
    if (fs.existsSync(tracePath)) {
      const lines = fs.readFileSync(tracePath, "utf8").trim().split("\n");
      console.log("--- trace (last 10) ---");
      for (const l of lines.slice(-10)) {
        const ev = JSON.parse(l) as { seq: number; kind: string; summary: string };
        console.log(`#${ev.seq} [${ev.kind}] ${ev.summary}`);
      }
    }
  };
  show();
  if (follow) {
    for (;;) {
      await new Promise((r) => setTimeout(r, 2000));
      show();
    }
  }
  return 0;
}

async function cmdTrap(): Promise<number> {
  const only = arg("--case");
  const results = await runTrapPack(REPO_ROOT, only);
  const md = renderTrapResults(results);
  fs.writeFileSync(path.join(REPO_ROOT, "TRAP_PACK_RESULTS.md"), md);
  for (const r of results) {
    console.log(`${r.passed ? "PASS" : "FAIL"}  ${r.name}  (${r.decision}; labels: ${r.labels.join(", ") || "none"}) — ${r.notes}`);
  }
  console.log(`\n${results.filter((r) => r.passed).length}/${results.length} passed. Full report: TRAP_PACK_RESULTS.md`);
  return results.every((r) => r.passed) ? 0 : 1;
}

async function cmdVerify(): Promise<number> {
  const runId = arg("--run");
  if (!runId) {
    console.error("verify needs --run <id>");
    return 2;
  }
  const auditPath = path.join(RUNS_BASE, runId, "audit.jsonl");
  const res = verifyAuditChain(auditPath);
  console.log(JSON.stringify(res, null, 2));
  return res.ok ? 0 : 1;
}

async function cmdDemo(): Promise<number> {
  const result = await runReview({
    prNumber: 1,
    fixtureDir: path.join(REPO_ROOT, "tests", "fixtures", "pr-1"),
    runId: undefined,
    runsBase: RUNS_BASE,
  });
  // Copy the demo run's artefacts to traces/demo-pr-1/ for the judges.
  const demoDir = path.join(REPO_ROOT, "traces", "demo-pr-1");
  fs.rmSync(demoDir, { recursive: true, force: true });
  fs.cpSync(path.join(RUNS_BASE, result.runId), demoDir, { recursive: true });
  console.log(`demo run ${result.runId} (${result.decision}) — artefacts copied to traces/demo-pr-1/`);
  console.log(JSON.stringify({
    run_id: result.runId, decision: result.decision, tokens: result.tokens,
    duration_ms: result.durationMs, tests_before: result.testsBefore?.passed ?? null,
    tests_after: result.testsAfter?.passed ?? null,
  }, null, 2));
  return 0;
}

async function main(): Promise<number> {
  const cmd = process.argv[2];
  try {
    switch (cmd) {
      case "review": return await cmdReview();
      case "watch": return await cmdWatch();
      case "kill": return await cmdKill();
      case "resume": return await cmdResume();
      case "monitor": return await cmdMonitor();
      case "trap": return await cmdTrap();
      case "verify": return await cmdVerify();
      case "demo": return await cmdDemo();
      default:
        usage();
        return cmd ? 2 : 0;
    }
  } catch (err) {
    if (err instanceof KillEngaged) {
      console.error(`stopped by kill switch: ${err.reason}`);
      return 130;
    }
    console.error(err instanceof Error ? err.message : String(err));
    return 1;
  }
}

void main().then((code) => {
  process.exitCode = code;
});
