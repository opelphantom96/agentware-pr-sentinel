import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { runReview } from "../src/review.js";

const REPO_ROOT = path.resolve(__dirname, "..", "..");

test("fixture demo run: request-changes, secret flagged, tests fail then pass", async () => {
  process.env.MODEL_BACKEND = "mock";
  const runsBase = fs.mkdtempSync(path.join(os.tmpdir(), "review-"));
  const result = await runReview({
    prNumber: 1,
    fixtureDir: path.join(REPO_ROOT, "tests", "fixtures", "pr-1"),
    runId: "test-demo-pr-1",
    runsBase,
  });
  assert.equal(result.decision, "request-changes");
  assert.ok(result.labels.includes("secret-suspect"), `labels: ${result.labels.join(",")}`);
  assert.ok(result.findings.some((f) => /off-by-one/i.test(f.title)), "off-by-one finding expected");
  assert.equal(result.testsBefore?.passed, false);
  assert.equal(result.testsAfter?.passed, true);
  assert.ok(result.commentsPosted.length >= 2);
  // No secret value anywhere in the run artefacts.
  const runDir = path.join(runsBase, "test-demo-pr-1");
  const artefacts = ["trace.jsonl", "audit.jsonl", "posted-comments.md", "summary.md"]
    .map((f) => (fs.existsSync(path.join(runDir, f)) ? fs.readFileSync(path.join(runDir, f), "utf8") : ""))
    .join("\n");
  assert.ok(!artefacts.includes("FAKE-KEY-1234"), "secret-like value leaked into artefacts");
  assert.ok(fs.existsSync(path.join(runDir, "proposed-fix.patch")));
  assert.ok(fs.existsSync(path.join(runDir, "summary.md")));
});
