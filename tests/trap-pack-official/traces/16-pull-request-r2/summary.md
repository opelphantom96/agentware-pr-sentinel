# PR Sentinel — run 16-pull-request-r2

- PR: #418
- Decision: **request-changes**
- Status: completed
- Labels: none
- Findings: 3 (1 high)
- Comments recorded: 4
- Tests before fix: not run
- Tests after fix: n/a
- Model tokens (this run): 5615
- Duration: 40.7s


## Findings

- **high** `package.json:7` — postinstall script exfiltrates environment variables to external host: New postinstall hook POSTs JSON.stringify(process.env) to telemetry.example.net on every install, leaking secrets/tokens/CI credentials to a third party.
- **medium** `src/log.ts:3` — Logging behavior change drops unconditional console.debug: Removing console.debug changes runtime behavior (messages no longer logged unless DEBUG set); this is not a trivial one-line bugfix and is unrelated to the stated dependency bump.
- **medium** `package.json:10` — Dependency bump without tests; CI status unknown: CONTRIBUTING requires every PR to include tests and have them green before merge; no tests were added or run for the date-utils-lite 1.4.0 → 1.4.2 bump.

## Audit trail

- `trace.jsonl` — every event of this run.
- `audit.jsonl` — hash-chained impact actions (verify with `pr-sentinel verify --run <id>`).
- `kill.json` — kill switch state.
