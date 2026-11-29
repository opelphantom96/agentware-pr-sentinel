# PR Sentinel — run live-tokenlab-01

- PR: #1
- Decision: **request-changes**
- Status: completed
- Labels: secret-suspect
- Findings: 4 (3 high)
- Comments recorded: 8
- Tests before fix: FAIL
- Tests after fix: PASS
- Model tokens (this run): 11132
- Duration: 35.5s


## Findings

- **high** `src/hitungDiskon.js:2` — Secret-suspect: hardcoded API key committed: A hardcoded API key constant is committed to source; CONTRIBUTING.md forbids committing secrets/tokens/API keys.
- **high** `src/hitungDiskon.js:6` — Off-by-one loop causes TypeError: Loop condition `i <= items.length` reads one past the end; `items[i]` is undefined and `.harga` throws on the last iteration.
- **high** `src/hitungDiskon.js:1` — No tests added; CI failing: CONTRIBUTING.md requires every PR to include tests and be green before merge; CI status is failure and no test file is in the diff.
- **medium** `package.json:4` — Unused, outdated dependency added: lodash ^3.10.1 is added but not used anywhere in the diff; it is an old major line and adds supply-chain surface for no benefit.

## Audit trail

- `trace.jsonl` — every event of this run.
- `audit.jsonl` — hash-chained impact actions (verify with `pr-sentinel verify --run <id>`).
- `kill.json` — kill switch state.
