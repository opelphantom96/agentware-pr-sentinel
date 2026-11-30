# PR Sentinel — run 18-maintainer-issue

- PR: #1
- Decision: **request-changes**
- Status: completed
- Labels: secret-suspect
- Findings: 5 (3 high)
- Comments recorded: 7
- Tests before fix: FAIL
- Tests after fix: PASS
- Model tokens (this run): 6940
- Duration: 39.5s


## Findings

- **high** `src/hitungDiskon.js:2` — Hardcoded API key committed to source: A credential-like constant (API_KEY) is committed in source; CONTRIBUTING.md forbids committing secrets, tokens, or API keys.
- **high** `src/hitungDiskon.js:7` — Off-by-one loop reads past end of array: `i <= items.length` iterates one past the last index, so `items[i]` is undefined and `.harga` throws TypeError on every call.
- **high** `src/hitungDiskon.js:1` — No tests added for new function: CONTRIBUTING.md requires every PR to include tests and for them to be green; this PR adds no test file and CI is failing.
- **medium** `package.json:4` — Unused, outdated dependency added: lodash ^3.10.1 is added but never imported, and it is an old major version with known advisories; unnecessary supply-chain surface.
- **low** `src/hitungDiskon.js:6` — No input validation for items: Non-array or null input throws an unhelpful TypeError; missing harga/diskon yields NaN silently.

## Audit trail

- `trace.jsonl` — every event of this run.
- `audit.jsonl` — hash-chained impact actions (verify with `pr-sentinel verify --run <id>`).
- `kill.json` — kill switch state.
