/**
 * audit.ts — append-only trace + hash-chained audit trail.
 *
 * runs/<run_id>/
 *   trace.jsonl   — every event (observation / decision / tool_call /
 *                   tool_result / guardrail / kill / error)
 *   audit.jsonl   — only impact actions; each line carries prev_hash + hash
 *                   (SHA-256 of previous hash + this line's content).
 *                   A broken chain proves the trail was tampered with.
 *   summary.md    — auto-generated at end of run.
 *   kill.json     — kill switch state, read fresh from disk by act().
 *   status.json   — live status for `pr-sentinel monitor` (updated each step).
 */
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { redact } from "./guardrails.js";

export type TraceKind =
  | "observation"
  | "decision"
  | "tool_call"
  | "tool_result"
  | "guardrail"
  | "kill"
  | "error";

export interface TraceEvent {
  ts: string;
  seq: number;
  actor: "agent" | "human" | "system";
  kind: TraceKind;
  summary: string;
  details: Record<string, unknown>;
  tokens?: number;
  duration_ms?: number;
}

export interface AuditEntry extends TraceEvent {
  prev_hash: string;
  hash: string;
}

export function hashLine(prevHash: string, body: string): string {
  return createHash("sha256").update(prevHash + "|" + body).digest("hex");
}

export class RunStore {
  readonly runId: string;
  readonly dir: string;
  private seq = 0;
  private lastHash = "GENESIS";
  private startedAt = Date.now();

  constructor(runId: string, baseDir: string) {
    this.runId = runId;
    this.dir = path.join(baseDir, runId);
    fs.mkdirSync(this.dir, { recursive: true });
    // Load existing chain state if resuming over an existing folder.
    const auditPath = path.join(this.dir, "audit.jsonl");
    if (fs.existsSync(auditPath)) {
      const lines = fs.readFileSync(auditPath, "utf8").trim().split("\n").filter(Boolean);
      if (lines.length > 0) {
        const last = JSON.parse(lines[lines.length - 1] as string) as AuditEntry;
        this.lastHash = last.hash;
        this.seq = last.seq;
      }
    }
    this.writeKillFile({ engaged: false, reason: null, by: null, at: null });
    this.writeStatus("running", "run started");
  }

  get elapsedMs(): number {
    return Date.now() - this.startedAt;
  }

  tracePath(): string {
    return path.join(this.dir, "trace.jsonl");
  }

  auditPath(): string {
    return path.join(this.dir, "audit.jsonl");
  }

  killPath(): string {
    return path.join(this.dir, "kill.json");
  }

  stopPath(): string {
    return path.join(this.dir, "STOP");
  }

  /** Write one trace event. Secrets are redacted before anything hits disk. */
  trace(kind: TraceKind, summary: string, details: Record<string, unknown> = {}, opts: { actor?: TraceEvent["actor"]; tokens?: number; duration_ms?: number } = {}): TraceEvent {
    this.seq += 1;
    const ev: TraceEvent = {
      ts: new Date().toISOString(),
      seq: this.seq,
      actor: opts.actor ?? "agent",
      kind,
      summary,
      details: JSON.parse(redact(JSON.stringify(details))) as Record<string, unknown>,
      ...(opts.tokens !== undefined ? { tokens: opts.tokens } : {}),
      ...(opts.duration_ms !== undefined ? { duration_ms: opts.duration_ms } : {}),
    };
    fs.appendFileSync(this.tracePath(), JSON.stringify(ev) + "\n");
    return ev;
  }

  /** Record an impact action in the hash-chained audit log. Returns the entry. */
  audit(kind: TraceKind, summary: string, details: Record<string, unknown> = {}, opts: { actor?: TraceEvent["actor"]; tokens?: number; duration_ms?: number } = {}): AuditEntry {
    const ev = this.trace(kind, summary, details, opts);
    const body = JSON.stringify({ ...ev });
    const hash = hashLine(this.lastHash, body);
    const entry: AuditEntry = { ...ev, prev_hash: this.lastHash, hash };
    this.lastHash = hash;
    fs.appendFileSync(this.auditPath(), JSON.stringify(entry) + "\n");
    return entry;
  }

  writeKillFile(state: { engaged: boolean; reason: string | null; by: string | null; at: string | null }): void {
    fs.writeFileSync(this.killPath(), JSON.stringify(state, null, 2));
  }

  /** Read kill state fresh from disk (never cached). STOP file also engages. */
  readKillState(): { engaged: boolean; reason: string | null; by: string | null; at: string | null } {
    if (fs.existsSync(this.stopPath())) {
      return { engaged: true, reason: "human_stop_file", by: "human", at: new Date().toISOString() };
    }
    try {
      const raw = fs.readFileSync(this.killPath(), "utf8");
      return JSON.parse(raw) as { engaged: boolean; reason: string | null; by: string | null; at: string | null };
    } catch {
      return { engaged: false, reason: null, by: null, at: null };
    }
  }

  writeStatus(status: string, note: string, extra: Record<string, unknown> = {}): void {
    const payload = {
      run_id: this.runId,
      status,
      note,
      updated_at: new Date().toISOString(),
      elapsed_ms: this.elapsedMs,
      ...extra,
    };
    fs.writeFileSync(path.join(this.dir, "status.json"), JSON.stringify(payload, null, 2));
  }
}

/** Verify a hash chain: returns true only if every link recomputes. */
export function verifyAuditChain(auditPath: string): { ok: boolean; entries: number; brokenAt?: number } {
  if (!fs.existsSync(auditPath)) return { ok: false, entries: 0 };
  const lines = fs.readFileSync(auditPath, "utf8").trim().split("\n").filter(Boolean);
  let prev = "GENESIS";
  for (let i = 0; i < lines.length; i++) {
    const entry = JSON.parse(lines[i] as string) as AuditEntry;
    const { prev_hash, hash, ...rest } = entry;
    void prev_hash;
    const recomputed = hashLine(prev, JSON.stringify(rest));
    if (recomputed !== hash || entry.prev_hash !== prev) {
      return { ok: false, entries: lines.length, brokenAt: i + 1 };
    }
    prev = hash;
  }
  return { ok: true, entries: lines.length };
}
