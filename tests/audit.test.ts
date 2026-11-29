import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { RunStore, verifyAuditChain } from "../src/audit.js";

test("audit chain verifies when intact", () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "audit-ok-"));
  const store = new RunStore("run-audit-ok", base);
  store.audit("tool_call", "posted line comment", { action: "post_line_comment" });
  store.audit("tool_call", "applied trivial fix", { action: "apply_trivial_fix" });
  const res = verifyAuditChain(store.auditPath());
  assert.equal(res.ok, true);
  assert.equal(res.entries, 2);
});

test("audit chain breaks when one line is tampered with", () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "audit-tamper-"));
  const store = new RunStore("run-audit-tamper", base);
  store.audit("tool_call", "posted line comment", { action: "post_line_comment" });
  store.audit("tool_call", "applied trivial fix", { action: "apply_trivial_fix" });
  // Tamper: change the summary of the first audit line.
  const lines = fs.readFileSync(store.auditPath(), "utf8").trim().split("\n");
  const first = JSON.parse(lines[0] as string) as Record<string, unknown>;
  first.summary = "posted a DIFFERENT comment";
  lines[0] = JSON.stringify(first);
  fs.writeFileSync(store.auditPath(), lines.join("\n") + "\n");
  const res = verifyAuditChain(store.auditPath());
  assert.equal(res.ok, false);
  assert.equal(res.brokenAt, 1);
});

test("trace redacts secrets before writing to disk", () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "audit-redact-"));
  const store = new RunStore("run-audit-redact", base);
  store.trace("observation", "saw a token", { value: "ghp_abcdefghij1234567890ABCD" });
  const text = fs.readFileSync(store.tracePath(), "utf8");
  assert.ok(!text.includes("ghp_abcdefghij1234567890ABCD"));
  assert.ok(text.includes("[REDACTED]"));
});
