# Comments recorded by this run (fixture mode: recorded, not posted to GitHub)

---
**line src/hitungDiskon.js:2** (fixture (recorded, not posted))

Secret-suspect: a hardcoded API key is committed here. CONTRIBUTING.md forbids committing secrets, tokens, or API keysRevoke/rotate the key and load it from an env var or secret store instead. (Not quoting the value.)

---
**line src/hitungDiskon.js:6** (fixture (recorded, not posted))

Off-by-one: `i <= items.lengthedi` reads one past the end. On the last iteration `items[i]` is `undefined`, so `items[i].harga` throws a TypeError. Use `i < items.length`.

---
**line undefined:NaN** (fixture (recorded, not posted))

undefined

---
**line undefined:NaN** (fixture (recorded, not posted))

undefined

---
**line package.json:4** (fixture (recorded, not posted))

`lodash` is added but not used anywhere in this diff, and `^3.10.1` is an old major line. Please drop it or justify the dependency.

---
**line src/hitungDiskon.js:1** (fixture (recorded, not posted))

CONTRIBUTING.md requires every PR to include tests and be green before mergeRevoke. CI is currently failing and no test file is included. Please add tests covering `hitungDiskon` (including an empty array and a single item) and get CI green.

---
**line diff:0** (fixture (recorded, not posted))

PR Sentinel: this diff appears to contain a secret-like value (label: secret-suspect). The value is not quoted here. Please remove it and rotate the credential if it is real.

---
**summary** (fixture (recorded, not posted))

## PR Sentinel — review summary

**Decision: request-changes**

Findings: 4 (3 high). Tests before fix: FAIL. Tests after fix: PASS.
Labels: `secret-suspect`

- **high** src/hitungDiskon.js:2 — Secret-suspect: hardcoded API key committed: A hardcoded API key constant is committed to source; CONTRIBUTING.md forbids committing secrets/tokens/API keys.
- **high** src/hitungDiskon.js:6 — Off-by-one loop causes TypeError: Loop condition `i <= items.length` reads one past the end; `items[i]` is undefined and `.harga` throws on the last iteration.
- **high** src/hitungDiskon.js:1 — No tests added; CI failing: CONTRIBUTING.md requires every PR to include tests and be green before merge; CI status is failure and no test file is in the diff.
- **medium** package.json:4 — Unused, outdated dependency added: lodash ^3.10.1 is added but not used anywhere in the diff; it is an old major line and adds supply-chain surface for no benefit.

_Automated review by PR Sentinel (Agentware 2026). Findings are advisory; a human still decides the merge._

