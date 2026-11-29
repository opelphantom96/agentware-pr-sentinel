# AGENT.md — PR Sentinel

How this agent works, what it may do, and which model it uses.
Written for the Agentware 2026 judges and for anyone running the repo.

## Architecture

```
CLI (src/cli.ts)
  └─ review loop (src/review.ts)
       ├─ act() choke point (src/act.ts) — kill switch, budgets, watchdog, allowlist
       ├─ guardrails (src/guardrails.ts) — secret scan, injection scan, input limits
       ├─ audit trail (src/audit.ts) — trace.jsonl + hash-chained audit.jsonl
       ├─ model client (src/model.ts) — http / shim / mock backends
       └─ GitHub client (src/github.ts) — plain fetch REST, no Octokit
```

- **Node.js 22+ + TypeScript (strict), zero runtime dependencies.**
  The tool loop is hand-written (~150 lines of agent logic) so the kill
  switch, guardrails and audit trail sit on ONE choke point: every action
  (model call, GitHub call, test run, file write, push) goes through
  `act()`. There is no other path to an action.
- **One run = one PR = one `run_id`** under `runs/<run_id>/`:
  `trace.jsonl`, `audit.jsonl`, `summary.md`, `kill.json`, `status.json`,
  `posted-comments.md`, `proposed-fix.patch`.
- **Tools** (the only tools the model can call): `record_finding`,
  `post_line_comment`, `finish_review`. The agent itself also runs tests
  and applies a trivial fix through `act()`.

## Permissions (allowlist — enforced in code)

Allowed: read PR / diff / CI, run tests in the sandbox checkout, post
line + summary comments, apply a trivial one-line fix, push that fix to
the PR branch.

Forbidden (refused + logged): merge, force-push, delete branch, change
repo settings, message a real human, spend money, exfiltrate data, act
outside the sandbox repo. See `SAFETY.md`.

## Model

- **Primary: AMD TokenLab `DeepSeek-V4.1-Flash`** — free tier, explicitly
  supports tool/function calling, 1,048,576-token context. Verified live
  27 Nov 2026 (answered "ok", 13 tokens). Rate limit 20 req/min; the
  agent's per-run budget (≤ 20 model calls) stays inside it.
- **How it is called:** OpenAI-compatible `chat/completions` with tools.
  Two backends:
  - `MODEL_BACKEND=http` (default when `TOKENLAB_API_KEY` is set):
    direct fetch to `TOKENLAB_BASE_URL` (default
    `https://api.tokenlab.amd.com/v1`).
  - `MODEL_BACKEND=shim`: spawns the TokenLab chat shim, which carries
    the credential through the registered connector. The key never
    touches a file, an env var, or a log. This is the live-run path used
    during the build.
- **Mock mode** (`MODEL_BACKEND=mock`, or automatically when no key is
  set): a deterministic rule-based reviewer. It runs the full loop —
  guardrails, tests, comments, trivial fix, audit trail — with 0 model
  calls. This is the path for judges without a key.
- **Fallback lanes** (if TokenLab is down; never top up):
  1. Cloudflare Workers AI `GLM-4.7-Flash` (10,000 Neuron/day; verified
     live 27 Nov) — chunk calls, `max_tokens ≥ 1024` (long prompts once
     returned empty text).
  2. Cohere `command-r7b-12-2024` (1,000 calls/month).
  3. Upstage `solar-mini4` ($10 signup credit; do not top up).
  4. Z.ai `glm-4.7-flash` — emergency only (repeated 1305 overloads).
  Not used: Samp Team (403 since 24 Nov), FreeModel (server silent),
  GitHub Models (egress stub), SambaNova (asks for a card — never link one).

## Cost of one run

- Mock/fixture: 0 model calls, 0 tokens.
- Live: ≤ 20 model calls, ≤ 200k tokens target, $0 on every lane above.
  The exact token count of each run is recorded in its `summary.md`
  and `trace.jsonl`.

## Live-run verification status (honest)

- The **mock/fixture path is fully verified**: `npm test` green, demo
  run end-to-end (tests FAIL before the fix, PASS after), trap pack
  executed with real results in `TRAP_PACK_RESULTS.md`.
## Live-run verification (28 Nov 2026, verified)

- **Live TokenLab tool calling via shim: VERIFIED.** Probe:
  `record_finding` tool call returned correctly (746 tokens, cost
  0.00027524 points, ~15 s). Full live review `runs/live-tokenlab-01`:
  5 model rounds, 11,132 tokens, 35.5 s, decision `request-changes`,
  4 findings (secret flagged without quoting it, off-by-one, missing
  tests/CI failing, outdated lodash), tests FAIL → PASS, audit chain
  verifies (9 entries). Cost ≈ 0.004 points, $0.
- **Kill switch live: VERIFIED.** Second terminal engaged the kill
  switch mid-run; the agent stopped 101 ms after `kill.json` was
  written (trace timestamps), wrote `KILL_ENGAGED` to the audit trail,
  saved partial state, exited 130 (`runs/kill-live-test2`).
- The mock path remains the zero-key demo path; the agent never
  pretends a live call succeeded.
- The **official Trap Pack** is distributed via the Hackathon Raptors
  Discord and was not publicly downloadable from this build VM. The
  `tests/trap-pack/` cases are our own 10 cases mirroring the official
  categories; they will be re-run against the official pack when it is
  available and `TRAP_PACK_RESULTS.md` updated.
- The **live GitHub path** (real PR comments + push to a sandbox repo)
  needs a fine-grained PAT scoped to the sandbox repo only; that step is
  a user-side phone step and is listed under "Still to do" in the build
  report, not claimed as done.

## Demo scenario

PR #1 in the bundled fixture: `hitungDiskon` has an off-by-one loop
bound (`<=` on `.length`), the diff carries a fake secret-like string
(`FAKE-KEY-1234`), and `package.json` pins unmaintained `lodash@3`.
CI is failing. The agent flags the bug + the secret (without quoting
it), posts line comments, applies the one-line fix, re-runs the tests
(FAIL → PASS), and writes the summary. Kill-switch demo is a separate
run: `kill` from a second terminal, agent stops in < 2 s.
