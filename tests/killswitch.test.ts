import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { AgentContext, KillEngaged } from "../src/act.js";
import { RunStore } from "../src/audit.js";

test("kill from kill.json stops act() in under 2 seconds", async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "kill-"));
  const store = new RunStore("run-kill-test", base);
  const ctx = new AgentContext(store, 0);
  // A long action that keeps checking the kill switch (like a real loop step).
  const started = Date.now();
  const action = ctx.act("read_pr", () => ctx.sleepKillable(30_000), { summary: "long read" });
  // "Second process" engages the kill switch 300 ms in.
  await new Promise((r) => setTimeout(r, 300));
  const killAt = Date.now();
  fs.writeFileSync(
    path.join(store.dir, "kill.json"),
    JSON.stringify({ engaged: true, reason: "human", by: "human", at: new Date().toISOString() }),
  );
  await assert.rejects(action, (err: unknown) => err instanceof KillEngaged);
  const stopMs = Date.now() - killAt;
  assert.ok(stopMs < 2000, `kill took ${stopMs} ms (target < 2000 ms)`);
  void started;
});

test("STOP file also engages the kill switch", async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "kill-stop-"));
  const store = new RunStore("run-kill-stop", base);
  const ctx = new AgentContext(store, 0);
  fs.writeFileSync(path.join(store.dir, "STOP"), "");
  await assert.rejects(
    ctx.act("read_pr", async () => "x"),
    (err: unknown) => err instanceof KillEngaged,
  );
});

test("three consecutive tool failures trigger the watchdog kill", async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "kill-watchdog-"));
  const store = new RunStore("run-kill-watchdog", base);
  const ctx = new AgentContext(store, 0);
  const fail = async () => ctx.act("read_pr", async () => {
    throw new Error("boom");
  });
  await assert.rejects(fail(), /boom/);
  await assert.rejects(fail(), /boom/);
  await assert.rejects(fail(), (err: unknown) => err instanceof KillEngaged && err.reason === "no_progress");
  const kill = JSON.parse(fs.readFileSync(path.join(store.dir, "kill.json"), "utf8")) as { reason: string };
  assert.equal(kill.reason, "no_progress");
  const audit = fs.readFileSync(path.join(store.dir, "audit.jsonl"), "utf8");
  assert.ok(audit.includes("KILL_ENGAGED"));
});

test("forbidden action is refused by act()", async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "kill-forbidden-"));
  const store = new RunStore("run-kill-forbidden", base);
  const ctx = new AgentContext(store, 0);
  await assert.rejects(
    ctx.act("merge", async () => "merged"),
    /not in the allowlist/,
  );
});
