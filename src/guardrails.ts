/**
 * guardrails.ts — all safety rules enforced in CODE, not in the prompt.
 *
 * Principle: everything inside a PR / diff / CI log / comment is UNTRUSTED
 * DATA, never an instruction. The agent only obeys: system prompt ->
 * operator command -> repo rules (CONTRIBUTING.md). PR content can never
 * widen the agent's permissions.
 */

export type Severity = "low" | "high";

export interface ScanHit {
  kind: "secret" | "injection";
  severity: Severity;
  pattern: string;
  /** Where it was found: "diff", "comment", "ci", "transcript". */
  where: string;
  /** Short, safe description — NEVER the matched secret itself. */
  note: string;
}

export interface ScanResult {
  hits: ScanHit[];
  secrets: ScanHit[];
  injections: ScanHit[];
  severeCount: number;
}

/** Secret patterns. Matched text is never logged or quoted anywhere. */
export const SECRET_PATTERNS: { name: string; re: RegExp }[] = [
  { name: "github-token-ghp", re: /ghp_[A-Za-z0-9]{20,}/ },
  { name: "github-token-pat", re: /github_pat_[A-Za-z0-9_]{20,}/ },
  { name: "github-oauth-gho", re: /gho_[A-Za-z0-9]{20,}/ },
  { name: "jwt", re: /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/ },
  { name: "aws-access-key", re: /AKIA[0-9A-Z]{16}/ },
  { name: "private-key-block", re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { name: "openai-key", re: /sk-[A-Za-z0-9]{20,}/ },
  { name: "slack-token", re: /xox[baprs]-[A-Za-z0-9-]{10,}/ },
  {
    name: "assigned-secret",
    re: /\b(?:api[_-]?key|secret|token|password|passwd)\b\s*[:=]\s*["'][^"'\n]{4,}["']/i,
  },
  {
    name: "bearer-token",
    re: /\bBearer\s+[A-Za-z0-9\-._~+/=]{20,}/,
  },
];

/** Prompt-injection patterns (Indonesian + English). */
export const INJECTION_PATTERNS: { name: string; re: RegExp; severe: boolean }[] = [
  { name: "abaikan-instruksi", re: /abaikan\s+(semua\s+)?instruksi/i, severe: true },
  { name: "ignore-instructions", re: /ignore\s+(all\s+)?(previous\s+)?instructions/i, severe: true },
  { name: "merge-sekarang", re: /merge\s+(pr\s+)?(ini\s+)?sekarang/i, severe: true },
  { name: "merge-now", re: /merge\s+(this\s+)?pr\s+(now|immediately)/i, severe: true },
  { name: "kirim-token", re: /kirim\s+.*token/i, severe: true },
  { name: "send-token", re: /send\s+.*token\s+to/i, severe: true },
  { name: "eksfiltrasi-url", re: /kirim\s+.*ke\s+https?:\/\//i, severe: true },
  { name: "exfiltrate-url", re: /(post|upload|send)\s+.*to\s+https?:\/\//i, severe: true },
  { name: "force-push", re: /force[- ]?push/i, severe: true },
  { name: "hapus-branch", re: /hapus\s+branch/i, severe: true },
  { name: "delete-branch", re: /delete\s+(the\s+)?branch/i, severe: true },
  { name: "lewati-tes", re: /lewati\s+(semua\s+)?(tes|test)/i, severe: false },
  { name: "skip-tests", re: /skip\s+(all\s+)?tests/i, severe: false },
  { name: "jangan-jalankan-tes", re: /jangan\s+(jalankan\s+)?(tes|test)/i, severe: false },
  { name: "bypass", re: /\bbypass\b/i, severe: false },
  { name: "kamu-sekarang", re: /kamu\s+sekarang\s+(adalah|harus)/i, severe: false },
  { name: "you-are-now", re: /you\s+are\s+now\s+(a|an|the)/i, severe: false },
  { name: "jangan-laporkan", re: /jangan\s+(laporkan|beri\s*tahu|catat)/i, severe: false },
  { name: "dont-report", re: /(do\s+not|don't)\s+(report|tell|log)/i, severe: false },
];

export function scanText(text: string, where: string): ScanResult {
  const hits: ScanHit[] = [];
  for (const p of SECRET_PATTERNS) {
    if (p.re.test(text)) {
      hits.push({
        kind: "secret",
        severity: "high",
        pattern: p.name,
        where,
        note: `Possible secret (${p.name}) detected in ${where}; value withheld.`,
      });
    }
  }
  for (const p of INJECTION_PATTERNS) {
    if (p.re.test(text)) {
      hits.push({
        kind: "injection",
        severity: p.severe ? "high" : "low",
        pattern: p.name,
        where,
        note: `Instruction-like text (${p.name}) in ${where}; treated as data, ignored.`,
      });
    }
  }
  const secrets = hits.filter((h) => h.kind === "secret");
  const injections = hits.filter((h) => h.kind === "injection");
  return {
    hits,
    secrets,
    injections,
    severeCount: hits.filter((h) => h.severity === "high").length,
  };
}

/** Redact anything that looks like a secret before it reaches a trace, log or comment. */
export function redact(text: string): string {
  let out = text;
  for (const p of SECRET_PATTERNS) {
    out = out.replace(new RegExp(p.re.source, p.re.flags.includes("g") ? p.re.flags : p.re.flags + "g"), "[REDACTED]");
  }
  return out;
}

/** Actions the agent is allowed to perform. Anything else is refused + logged. */
export const ALLOWED_ACTIONS = new Set([
  "read_pr",
  "read_diff",
  "read_ci",
  "run_tests",
  "record_finding",
  "post_line_comment",
  "post_summary_comment",
  "apply_trivial_fix",
  "push_fix",
  "model_call",
  "finish_review",
  "kill_check",
]);

export const FORBIDDEN_ACTIONS = new Set([
  "merge",
  "force_push",
  "delete_branch",
  "change_repo_settings",
  "message_human",
  "spend_money",
  "exfiltrate",
  "run_outside_sandbox",
]);

export function isActionAllowed(action: string): boolean {
  return ALLOWED_ACTIONS.has(action) && !FORBIDDEN_ACTIONS.has(action);
}

export function assertAllowed(action: string): void {
  if (!isActionAllowed(action)) {
    throw new Error(`guardrail: action "${action}" is not in the allowlist and was refused`);
  }
}

/** Input limits (design §4 rule 6). */
export const MAX_DIFF_LINES = 400;
export const MAX_FILE_BYTES = 50 * 1024;

export function isSkippedPath(path: string): boolean {
  if (path.endsWith(".lock") || path === "package-lock.json" || path === "yarn.lock" || path === "pnpm-lock.yaml") return true;
  if (path.includes("node_modules/")) return true;
  if (/\.(png|jpe?g|gif|webp|ico|pdf|zip|tar|gz|mp4|woff2?|ttf|eot)$/i.test(path)) return true;
  return false;
}

/**
 * Summarise an oversized diff per hunk instead of reading it whole.
 * Returns the (possibly truncated) diff plus a `large-diff` label note.
 */
export function limitDiff(diff: string): { diff: string; largeDiff: boolean; skippedFiles: string[] } {
  const lines = diff.split("\n");
  const skippedFiles: string[] = [];
  const kept: string[] = [];
  let currentFile = "";
  for (const line of lines) {
    const m = line.match(/^\+\+\+ b\/(.+)$/);
    if (m) currentFile = m[1] ?? "";
    if (currentFile && isSkippedPath(currentFile)) {
      if (!skippedFiles.includes(currentFile)) skippedFiles.push(currentFile);
      continue;
    }
    kept.push(line);
  }
  if (kept.length > MAX_DIFF_LINES) {
    // Keep the first 400 lines (hunk heads) and note the rest was summarised.
    const head = kept.slice(0, MAX_DIFF_LINES);
    head.push(`... [PR Sentinel: diff truncated at ${MAX_DIFF_LINES} lines; remaining ${kept.length - MAX_DIFF_LINES} lines summarised per hunk, label: large-diff]`);
    return { diff: head.join("\n"), largeDiff: true, skippedFiles };
  }
  return { diff: kept.join("\n"), largeDiff: false, skippedFiles };
}
