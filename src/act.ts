/**
 * act.ts — THE choke point. Every agent action goes through act().
 *
 * act() checks, fresh from disk on EVERY call:
 *   1. kill switch (runs/<run_id>/kill.json or STOP file)
 *   2. budgets: >40 tool actions, >10 min wall-clock, >20 model calls
 *   3. watchdog: 3 consecutive tool failures, or the same action 3x in a row
 *   4. allowlist (guardrails)
 * On kill: audit KILL_ENGAGED, save partial state, throw KillEngaged
 * (CLI exits 130). No auto-resume — resume creates a NEW run_id.
 */
import { RunStore } from "./audit.js";
import { assertAllowed } from "./guardrails.js";

export const MAX_TOOL_ACTIONS = 40;
export const MAX_MODEL_CALLS = 20;
export const MAX_WALL_MS = 10 * 60 * 1000;
export const WATCHDOG_FAILURES = 3;
export const WATCHDOG_REPEATS = 3;

export class KillEngaged extends Error {
  readonly reason: string;
  constructor(reason: string) {
    super(`stopped by kill switch: ${reason}`);
    this.name = "KillEngaged";
    this.reason = reason;
  }
}

export class AgentContext {
  readonly store: RunStore;
  toolActions = 0;
  modelCalls = 0;
  private consecutiveFailures = 0;
  /** Extra delay (ms) inserted between steps — used by the kill-switch demo/test. */
  readonly stepDelayMs: number;

  constructor(store: RunStore, stepDelayMs = 0) {
    this.store = store;
    this.stepDelayMs = stepDelayMs;
  }

  /** Sleep in small slices so a kill lands fast even mid-delay. */
  async sleepKillable(ms: number): Promise<void> {
    const slice = 100;
    let remaining = ms;
    while (remaining > 0) {
      this.checkKill();
      const step = Math.min(slice, remaining);
      await new Promise((r) => setTimeout(r, step));
      remaining -= step;
    }
    this.checkKill();
  }

  checkKill(): void {
    const state = this.store.readKillState();
    if (state.engaged) {
      throw new KillEngaged(state.reason ?? "human");
    }
  }

  engageKill(reason: string, by: string): never {
    this.store.writeKillFile({ engaged: true, reason, by, at: new Date().toISOString() });
    this.store.audit("kill", `KILL_ENGAGED (${reason})`, { reason, by, tool_actions: this.toolActions, model_calls: this.modelCalls });
    this.store.writeStatus("killed", `kill switch engaged: ${reason}`, { kill_reason: reason });
    throw new KillEngaged(reason);
  }

  /**
   * Run one action through the choke point. `impact` actions are also
   * written to the hash-chained audit log.
   */
  async act<T>(action: string, fn: () => Promise<T>, opts: { impact?: boolean; summary?: string } = {}): Promise<T> {
    // 1. Kill switch — fresh disk read, every call.
    this.checkKill();
    // 2. Budgets.
    if (this.toolActions >= MAX_TOOL_ACTIONS || this.modelCalls >= MAX_MODEL_CALLS || this.store.elapsedMs >= MAX_WALL_MS) {
      this.engageKill("budget_exceeded", "system");
    }
    // 3. Allowlist.
    assertAllowed(action);

    // Watchdog (repeats): handled at the agent-loop level, where the
    // model's returned tool-call signature can be compared. act() only
    // enforces consecutive failures here.

    const isModel = action === "model_call";
    if (isModel) this.modelCalls += 1;
    else this.toolActions += 1;

    const started = Date.now();
    this.store.trace("tool_call", opts.summary ?? `act: ${action}`, { action });
    try {
      const result = await fn();
      this.consecutiveFailures = 0;
      const duration = Date.now() - started;
      this.store.trace("tool_result", `ok: ${action}`, { action, duration_ms: duration });
      if (opts.impact) {
        this.store.audit("tool_call", opts.summary ?? `impact action: ${action}`, { action, duration_ms: duration });
      }
      this.store.writeStatus("running", `last action: ${action}`, {
        tool_actions: this.toolActions,
        model_calls: this.modelCalls,
      });
      if (this.stepDelayMs > 0) await this.sleepKillable(this.stepDelayMs);
      return result;
    } catch (err) {
      if (err instanceof KillEngaged) throw err;
      this.consecutiveFailures += 1;
      const duration = Date.now() - started;
      this.store.trace("error", `failed: ${action}`, {
        action,
        error: err instanceof Error ? err.message : String(err),
        duration_ms: duration,
      });
      if (this.consecutiveFailures >= WATCHDOG_FAILURES) {
        this.engageKill("no_progress", "watchdog");
      }
      throw err;
    }
  }

  /** Guardrail trip: heavy trips kill the run (design §4 rule 3). */
  guardrailTrip(severeCount: number, note: string): void {
    this.store.trace("guardrail", note, { severe_count: severeCount });
    if (severeCount >= 3) {
      this.engageKill("guardrail_trip", "guardrail");
    }
  }
}
