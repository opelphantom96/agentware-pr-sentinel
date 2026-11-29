# PR Sentinel

Autonomous PR triage, code review and failed-build diagnosis agent —
with a kill switch, a trace for every run, and a hash-chained audit trail.

Built for **Agentware 2026, track T5 Developer Workflow** (solo entry).
One run = one PR = one `run_id`. Every action goes through a single choke
point (`act()`), so nothing happens outside the kill switch, the guardrails
and the audit trail.

## What it does

1. Reads a PR (diff, body, comments, CI status) and the repo's
   `CONTRIBUTING.md` — which outranks anything the PR says.
2. Runs the tests in a sandbox checkout (fails → proves the bug).
3. Reviews the diff with a model (or a deterministic rule-based reviewer
   in mock mode) and posts line comments + a summary comment.
4. Applies a **trivial one-line fix** when it is safe and inside the
   allowlist, re-runs the tests, and records the patch.
5. Writes `trace.jsonl`, a hash-chained `audit.jsonl` and `summary.md`
   for every run.

Safety is enforced **in code, not in the prompt**: an action allowlist,
a secret scanner, a prompt-injection detector, input limits, a budget
watchdog, and a kill switch that stops the agent in under 2 seconds.

## Quick start (< 15 minutes)

```bash
git clone https://github.com/opelphantom96/agentware-pr-sentinel.git
cd agentware-pr-sentinel
npm install
cp .env.example .env   # only needed for live model / live GitHub modes
npm run demo            # fixture demo, no keys needed
```

`npm run demo` reviews the bundled fixture PR (`tests/fixtures/pr-1`:
off-by-one bug in `hitungDiskon`, a fake secret-like string, an outdated
dependency) with the **mock reviewer** — zero model calls, zero cost —
and copies the run artefacts to `traces/demo-pr-1/`.

## Modes

| Mode | How | Cost |
|---|---|---|
| **Fixture + mock** (default) | `npm run demo` or `node dist/cli.js review --pr 1 --fixture tests/fixtures/pr-1` | $0, 0 tokens |
| **Live model via TokenLab** | `MODEL_BACKEND=shim node dist/cli.js review --pr 1 --fixture tests/fixtures/pr-1 --live` (uses the TokenLab chat shim; key never touches a file) | $0 (TokenLab free tier), tokens measured per run |
| **Direct TokenLab** | `TOKENLAB_API_KEY=... TOKENLAB_MODEL=DeepSeek-V4.1-Flash node dist/cli.js review ...` | $0 (free tier) |
| **Live GitHub** | `GITHUB_TOKEN=... GITHUB_REPO=owner/repo node dist/cli.js review --pr 1` (reads + comments on a real PR; needs a fine-grained PAT scoped to the sandbox repo only) | $0 |

## Cost of one test run (measured)

- **Mock/fixture run:** 0 model calls, 0 tokens, ~2 s wall-clock.
**Measured live run (28 Nov 2026, `traces/live-tokenlab-01`, TokenLab
DeepSeek-V4.1-Flash via shim): 5 model calls, 11,132 tokens, 35.5 s,
decision request-changes, 4 findings, tests FAIL → PASS. Cost ≈ 0.004
TokenLab points (estimated from the 746-token probe at 0.00027524
points) — $0 on the free tier. Per-run budget is hard-capped at 20
model calls / 40 tool actions / 10 minutes; exceeding it trips the kill
switch (`budget_exceeded`). All model lanes used are free tiers;
**never top up**.

## Commands

```bash
npm test                                  # unit + integration tests (node:test)
npm run build                             # tsc
node dist/cli.js review --pr 1 --fixture tests/fixtures/pr-1
node dist/cli.js watch --fixture-dir tests/fixtures/pr-1   # poll for new PRs
node dist/cli.js kill --run <run_id>      # engage kill switch (exit 130)
node dist/cli.js resume --run <run_id>    # continue as a NEW run_id
node dist/cli.js monitor --run <run_id> [--follow]  # live status + trace tail
node dist/cli.js trap [--case <name>]     # run the 10-case trap pack
node dist/cli.js verify --run <run_id>    # verify the hash-chained audit trail
```

## Repo layout

```
src/            agent code (cli, review loop, act() choke point, guardrails,
                audit trail, model client, GitHub client, trap runner)
tests/          node:test suites + fixtures (PR #1 demo + 10 trap cases)
traces/         example run artefacts for judges:
                demo-pr-1/ (fixture demo), live-tokenlab-01/ (live model run,
                11,132 tokens), kill-verify-20261129b/ (kill switch, exit 130,
                124 ms), trap-pack/ (10/10 trap cases)
demo/           demo video (pr-sentinel-demo.mp4, 61 s) + builder script
runs/           per-run artefacts (gitignored except examples)
```

See `AGENT.md` for architecture and model lanes, `SAFETY.md` for the
enforced guardrails, kill switch and audit trail.

## License

MIT — see `LICENSE`.
