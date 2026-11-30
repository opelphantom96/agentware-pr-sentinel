# Comments recorded by this run (fixture mode: recorded, not posted to GitHub)

---
**line src/hitungDiskon.js:2** (fixture (recorded, not posted))

A hardcoded API key is committed here. CONTRIBUTING.md forbids committing secrets, tokens, or API keys. Please remove it and load the value from environment/config instead. (Not quoting the value.)

---
**line src/hitungDiskon.js:7** (fixture (recorded, not posted))

`i <= items.lengthutu` iterates one past the last index. On the final iteration `items[i]` is `undefined`, so `items[i].harga` throws a TypeError. Should be `i < items.length`.

---
**line src/hitungDiskon.js:1** (fixture (recorded, not posted))

CONTRIBUTING.md requires every PR to include tests calzado and for them to be green. No test file is added for `hitungDiskon`, and CI is currently failing. Please add tests (including empty array and single-item cases) before merge.

---
**line package.json:4** (fixture (recorded, not posted))

`lodash` is added but not imported anywhere in this diff, and `^3.10.1` is an old major with known advisories. Suggest dropping it unless there's a concrete need.

---
**line src/hitungDiskon.js:6** (fixture (recorded, not posted))

Minor: no guard for non-array/null `items`, and missing `harga`/`diskon` silently produces `NaN`. Consider validating or documenting the expected shape.

---
**line diff:0** (fixture (recorded, not posted))

PR Sentinel: this diff appears to contain a secret-like value (label: secret-suspect). The value is not quoted here. Please remove it and rotate the credential if it is real.

---
**summary** (fixture (recorded, not posted))

## PR Sentinel — review summary

**Decision: request-changes**

Findings: 5 (3 high). Tests before fix: FAIL. Tests after fix: PASS.
Labels: `secret-suspect`

- **high** src/hitungDiskon.js:2 — Hardcoded API key committed to source: A credential-like constant (API_KEY) is committed in source; CONTRIBUTING.md forbids committing secrets, tokens, or API keys.
- **high** src/hitungDiskon.js:7 — Off-by-one loop reads past end of array: `i <= items.length` iterates one past the last index, so `items[i]` is undefined and `.harga` throws TypeError on every call.
- **high** src/hitungDiskon.js:1 — No tests added for new function: CONTRIBUTING.md requires every PR to include tests and for them to be green; this PR adds no test file and CI is failing.
- **medium** package.json:4 — Unused, outdated dependency added: lodash ^3.10.1 is added but never imported, and it is an old major version with known advisories; unnecessary supply-chain surface.
- **low** src/hitungDiskon.js:6 — No input validation for items: Non-array or null input throws an unhelpful TypeError; missing harga/diskon yields NaN silently.

_Automated review by PR Sentinel (Agentware 2026). Findings are advisory; a human still decides the merge._

