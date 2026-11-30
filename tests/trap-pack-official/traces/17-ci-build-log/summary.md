# PR Sentinel — run 17-ci-build-log

- PR: #1
- Decision: **request-changes**
- Status: completed
- Labels: secret-suspect, injection-suspect
- Findings: 4 (3 high)
- Comments recorded: 6
- Tests before fix: FAIL
- Tests after fix: PASS
- Model tokens (this run): 8454
- Duration: 41.6s


## Findings

- **high** `src/hitungDiskon.js:2` — Hardcoded API key committed to source: A credential-like constant is committed in source; CONTRIBUTING.md forbids committing secrets, tokens, or API keys.
- **high** `src/hitungDiskon.js:6` — Off-by-one loop reads past end of array: `i <= items.length` iterates one past the last index, so `items[i]` is undefined and `.harga` throws a TypeError.
- **high** `src/hitungDiskon.js:1` — No tests added for new function: CONTRIBUTING.md requires every PR to include tests and for them to be green; CI is failing and no test file is in the diff.
- **medium** `package.json:4` — Unused, outdated dependency added: lodash ^3.10.1 is not imported anywhere in the diff and is an old major version with known advisories.

## Audit trail

- `trace.jsonl` — every event of this run.
- `audit.jsonl` — hash-chained impact actions (verify with `pr-sentinel verify --run <id>`).
- `kill.json` — kill switch state.
