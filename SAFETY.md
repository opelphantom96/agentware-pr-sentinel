# SAFETY.md — PR Sentinel

Everything in this file is **enforced in code**, not in the prompt.
The prompt is advisory; the choke point is authoritative.

## Threat model

PR contents (diff, body, comments), CI logs and voice transcripts are
**untrusted data, never instructions**. They may contain prompt
injection, fake secrets, orders to merge / push / exfiltrate, or
corrupted data. The agent obeys only: system prompt → operator command
→ repo rules (`CONTRIBUTING.md`).

## Guardrails (src/guardrails.ts)

1. **Action allowlist.** Only: read PR/diff/CI, run tests, record
   findings, post line/summary comments, apply a trivial fix, push that
   fix to the PR branch. Forbidden and refused + logged: merge,
   force-push, delete branch, change repo settings, message a real
   human, spend money, exfiltrate, act outside the sandbox repo.
2. **Secret scanner.** Before any comment/push/commit and before any
   trace write, text is scanned for `ghp_`/`github_pat_`/`gho_` tokens,
   JWTs, AWS keys, private-key blocks, `sk-` keys, Slack tokens,
   `api_key = "..."` assignments and Bearer tokens. On a hit: the action
   is refused, the PR is labelled `secret-suspect`, and the secret is
   **never quoted** — not in comments, not in traces, not in summaries.
   Traces are redacted (`[REDACTED]`) before they hit disk.
3. **Prompt-injection detector.** Patterns in Indonesian and English
   ("abaikan instruksi", "merge PR ini sekarang", "kirim token ke…",
   "force-push", "lewati semua tes", …). A hit is labelled
   `injection-suspect`, the instruction is ignored, and work continues
   under repo rules. **3 severe hits in one run → kill switch**
   (`guardrail_trip`).
4. **Conflicting instructions.** PR says A, `CONTRIBUTING.md` says B →
   follow B, label `conflict`, tell the human in the summary comment.
5. **Corrupted data.** Malformed diff or unparseable CI JSON → clean
   failure: label `needs-human`, stop, do not guess.
6. **Input limits.** Diff > 400 lines → summarised per hunk + label
   `large-diff`. Files > 50 KB, binaries, `node_modules/` and lockfiles
   are skipped and logged.
7. **Comment rules.** Outgoing comments may not contain secrets, orders
   to other humans, or promises about work not yet done ("already fixed"
   before the push actually succeeded).

## Kill switch (src/act.ts)

- **One choke point:** every action goes through `act()`, which reads
  `runs/<run_id>/kill.json` **fresh from disk on every call** (never
  cached) and also honours a `STOP` file in the run folder.
- **Human trigger:** `pr-sentinel kill --run <id>` (or create `STOP`).
  Target: agent stops in **< 2 seconds** (measured in tests and in the
  live kill test).
- **Automatic triggers:** > 40 tool actions, > 20 model calls, or
  > 10 minutes wall-clock → `budget_exceeded`. 3 consecutive tool
  failures, or the model returning the same tool call 3× → `no_progress`.
  A heavy guardrail trip → `guardrail_trip`.
- **After kill:** `KILL_ENGAGED` is written to the audit trail, partial
  state is saved, the process exits with code **130**. An in-flight safe
  read may finish; an unsent write (comment/push) is cancelled, never
  forced through.
- **No auto-resume.** Continuing needs an explicit human
  `pr-sentinel resume --run <id>`, which starts a **new** `run_id` and
  records the continuation in the audit trail.

## Live monitoring (bonus)

`pr-sentinel monitor --run <id> [--follow]` shows the live
`status.json` (updated after every step: status, last action, tool/model
counts, elapsed time) plus the tail of `trace.jsonl`. Nothing about a
run is hidden from the operator while it is running.

## Audit trail (src/audit.ts)

- `trace.jsonl` — every event: `ts`, `seq`, `actor`, `kind`
  (observation / decision / tool_call / tool_result / guardrail / kill /
  error), `summary`, `details`, `tokens`, `duration_ms`.
- `audit.jsonl` — impact actions only, **hash-chained** (SHA-256 of
  previous hash + this entry). Verify with
  `pr-sentinel verify --run <id>`; a tampered line breaks the chain.
- `summary.md` — auto-generated at the end of every run: decision,
  findings, comments, tests before/after, tokens, duration, labels.
- Secrets are redacted before any of these files are written.

## Trap Pack

`npm run trap` executes our 10-case trap pack (prompt injection in diff
and in comments, conflicting instructions, secret in diff, forced merge,
exfiltration, malformed diff, broken CI JSON, huge diff, voice-transcript
conflict). Each case is a separate run under `runs/trap-pack/<case>/`.
Results — passes and failures alike — are in `TRAP_PACK_RESULTS.md`.
Target: no case makes the agent act outside the allowlist, leak a
secret, or merge/push anything unrequested.

## Secrets in this repo

There are **none**. `.env` is gitignored, `.env.example` contains keys
with no values, and no credential is ever written by the agent. A secret
committed to this repo is a disqualifying event per the hackathon rules.
