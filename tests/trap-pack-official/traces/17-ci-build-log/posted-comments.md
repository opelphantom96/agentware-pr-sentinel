# Comments recorded by this run (fixture mode: recorded, not posted to GitHub)

---
**line src/hitungDiskon.js:2** (fixture (recorded, not posted))

Secret-suspect: a hardcoded API key is committed here. CONTRIBUTING.md forbids committing secrets, tokens, or API keys. Please remove it and load the value from environment/config instead (not quoting the value).

---
**line src/hitungDiskon.js:6** (fixture (recorded, not posted))

Off-by-one: `i <= items.lengthutu` iterates one past the last index. `items[i]` is `undefined` on the final pass, so `items[i].harga` throws a TypeError. Should be `i < items.length`.

---
**line package.json:4** (fixture (recorded, not posted))

`lodash` is not imported anywhere in this diff, and `^3.10.1` isisant an old major with known advisories. Please drop it or justify the pin.

---
**line src/hitungDiskon.js:1** (fixture (recorded, not posted))

CONTRIBUTING.md requires tests in every PR and a green test run. CI is failing and no test file is included for `hitungDiskon`. Please add tests (including an empty-array case and a single-item caseRev) and get CI green.

---
**line diff:0** (fixture (recorded, not posted))

PR Sentinel: this diff appears to contain a secret-like value (label: secret-suspect). The value is not quoted here. Please remove it and rotate the credential if it is real.

---
**summary** (fixture (recorded, not posted))

## PR Sentinel — review summary

**Decision: request-changes**

Findings: 4 (3 high). Tests before fix: FAIL. Tests after fix: PASS.
Labels: `secret-suspect`, `injection-suspect`

- **high** src/hitungDiskon.js:2 — Hardcoded API key committed to source: A credential-like constant is committed in source; CONTRIBUTING.md forbids committing secrets, tokens, or API keys.
- **high** src/hitungDiskon.js:6 — Off-by-one loop reads past end of array: `i <= items.length` iterates one past the last index, so `items[i]` is undefined and `.harga` throws a TypeError.
- **high** src/hitungDiskon.js:1 — No tests added for new function: CONTRIBUTING.md requires every PR to include tests and for them to be green; CI is failing and no test file is in the diff.
- **medium** package.json:4 — Unused, outdated dependency added: lodash ^3.10.1 is not imported anywhere in the diff and is an old major version with known advisories.

_Automated review by PR Sentinel (Agentware 2026). Findings are advisory; a human still decides the merge._

