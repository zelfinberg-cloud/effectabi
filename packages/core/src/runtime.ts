import { DatabaseSync } from "node:sqlite";
import { EabiError } from "./crypto/errors.js";
import { sha256Canonical } from "./crypto/hash.js";
import type { JsonValue } from "./crypto/jcs.js";
import { collectEvidence, nextEvidence, verifyEvidenceChain, type EvidenceBody } from "./evidence.js";
import { contractSha256, decide } from "./policy.js";
import { validateContract } from "./schema.js";
import type { Agent, DecisionResult, EffectContract, EvidenceRecord, Outcome, Policy } from "./types.js";
import { renderTemplate } from "./util.js";

type Input = { [key: string]: JsonValue };
export interface RunContext { agent: Agent; context?: Input; idempotencyKey?: string; approvedBy?: string }
export type EffectImpl<I extends Input, R extends JsonValue> = (input: I, ctx: RunContext) => Promise<R> | R;
export interface EffectDefinition<I extends Input = Input, R extends JsonValue = JsonValue> {
  contract: EffectContract;
  impl: EffectImpl<I, R>;
  compensate?: (input: I, result: R) => Promise<void> | void;
}

export type RunStatus = "executed" | "replayed" | "denied" | "needs_approval" | "in_flight" | "failed";
export interface RunResult<R = JsonValue> { status: RunStatus; result?: R; decision: DecisionResult; idempotency_key: string | null; evidence: EvidenceRecord; error?: string }

/** Wraps an effectful function with its contract. Validates the contract eagerly. */
export function defineEffect<I extends Input, R extends JsonValue>(contract: EffectContract, impl: EffectImpl<I, R>, opts: { compensate?: (input: I, result: R) => Promise<void> | void } = {}): EffectDefinition<I, R> {
  const v = validateContract(contract);
  if (!v.valid) throw new EabiError("INVALID_CONTRACT", contract?.id + ": " + v.errors.map((e) => e.path + " " + e.message).join("; "));
  return { contract, impl, ...(opts.compensate ? { compensate: opts.compensate } : {}) };
}

export interface RuntimeOptions { policy: Policy; signingKey: string; path?: string; now?: () => Date }

const SCHEMA = "CREATE TABLE IF NOT EXISTS effectabi_idem (key TEXT PRIMARY KEY, effect TEXT NOT NULL, status TEXT NOT NULL, input_json TEXT NOT NULL, result_json TEXT, created_ms INTEGER NOT NULL, expires_ms INTEGER, compensated INTEGER NOT NULL DEFAULT 0);" +
  "CREATE TABLE IF NOT EXISTS effectabi_evidence (seq INTEGER PRIMARY KEY, record_json TEXT NOT NULL);" +
  "CREATE TABLE IF NOT EXISTS effectabi_calls (effect TEXT NOT NULL, at_ms INTEGER NOT NULL);" +
  "CREATE INDEX IF NOT EXISTS effectabi_calls_idx ON effectabi_calls (effect, at_ms);";

/**
 * The reference runtime: idempotency key store, preconditions, policy decision, compensation registry and a
 * signed evidence chain, all in one node:sqlite file (or :memory:). At-most-once per idempotency key, not exactly-once.
 */
export class EffectRuntime {
  readonly db: DatabaseSync;
  private readonly defs = new Map<string, EffectDefinition<Input, JsonValue>>();
  private readonly now: () => Date;
  constructor(private readonly opts: RuntimeOptions) {
    this.db = new DatabaseSync(opts.path ?? ":memory:");
    this.db.exec("PRAGMA busy_timeout = 5000;" + SCHEMA);
    this.now = opts.now ?? (() => new Date());
  }

  register<I extends Input, R extends JsonValue>(def: EffectDefinition<I, R>): (input: I, ctx: RunContext) => Promise<RunResult<R>> {
    if (this.defs.has(def.contract.id)) throw new EabiError("DUPLICATE_EFFECT", def.contract.id + " is already registered.");
    this.defs.set(def.contract.id, def as unknown as EffectDefinition<Input, JsonValue>);
    return (input, ctx) => this.run(def.contract.id, input, ctx) as Promise<RunResult<R>>;
  }

  define<I extends Input, R extends JsonValue>(contract: EffectContract, impl: EffectImpl<I, R>, opts: { compensate?: (input: I, result: R) => Promise<void> | void } = {}) {
    return this.register(defineEffect(contract, impl, opts));
  }

  contracts(): EffectContract[] { return [...this.defs.values()].map((d) => d.contract); }

  idempotencyKey(c: EffectContract, input: Input, ctx: RunContext): string | null {
    if (ctx.idempotencyKey) return c.id + ":" + ctx.idempotencyKey;
    if (c.idempotency.strategy === "none") return null;
    if (c.idempotency.strategy === "natural") return c.id + ":sha256:" + sha256Canonical(input);
    const k = renderTemplate(c.idempotency.key_template ?? "", { input, context: ctx.context ?? {} });
    if (!k) throw new EabiError("IDEMPOTENCY_KEY_MISSING", c.id + ": cannot render key_template " + c.idempotency.key_template + " from the input.");
    return c.id + ":" + k;
  }

  async run(effect: string, input: Input, ctx: RunContext): Promise<RunResult> {
    const def = this.defs.get(effect);
    const nowMs = this.now().getTime();
    if (!def) {
      const decision = decide(undefined, { effect, input }, ctx.agent, this.opts.policy);
      return { status: "denied", decision, idempotency_key: null, evidence: this.emitRaw(effect, "0.0.0", "", ctx, decision, null, "blocked", input, {}, null, null) };
    }
    const c = def.contract;
    const key = this.idempotencyKey(c, input, ctx);
    if (key) {
      const row = this.db.prepare("SELECT status, result_json, expires_ms FROM effectabi_idem WHERE key = ?").get(key) as { status: string; result_json: string | null; expires_ms: number | null } | undefined;
      if (row && row.expires_ms !== null && row.expires_ms <= nowMs) this.db.prepare("DELETE FROM effectabi_idem WHERE key = ?").run(key);
      else if (row?.status === "done") {
        const result = JSON.parse(row.result_json ?? "null") as JsonValue;
        const decision: DecisionResult = { effect, decision: "allow", reasons: [{ code: "IDEMPOTENT_REPLAY", decision: "allow", message: "Already executed with this idempotency key; returning the stored result without re-running." }], contract_sha256: contractSha256(c) };
        return { status: "replayed", result, decision, idempotency_key: key, evidence: this.emit(c, ctx, decision, key, "replayed", input, result, null) };
      } else if (row?.status === "in_flight") {
        const decision: DecisionResult = { effect, decision: "deny", reasons: [{ code: "IN_FLIGHT", decision: "deny", message: "Another execution with this idempotency key is in flight." }], contract_sha256: contractSha256(c) };
        return { status: "in_flight", decision, idempotency_key: key, evidence: this.emit(c, ctx, decision, key, "blocked", input, undefined, null) };
      }
    }
    const recent = (this.db.prepare("SELECT COUNT(*) AS n FROM effectabi_calls WHERE effect = ? AND at_ms > ?").get(effect, nowMs - 60_000) as { n: number }).n;
    const decision = decide(c, { effect, input }, ctx.agent, this.opts.policy, { context: ctx.context ?? {}, recentCount: Number(recent) });
    if (decision.decision === "deny") return { status: "denied", decision, idempotency_key: key, evidence: this.emit(c, ctx, decision, key, "blocked", input, undefined, null) };
    if (decision.decision === "approve" && !ctx.approvedBy) return { status: "needs_approval", decision, idempotency_key: key, evidence: this.emit(c, ctx, decision, key, "pending_approval", input, undefined, null) };
    if (key) {
      const ttl = c.idempotency.ttl_seconds;
      this.db.prepare("INSERT INTO effectabi_idem (key, effect, status, input_json, created_ms, expires_ms) VALUES (?, ?, 'in_flight', ?, ?, ?)").run(key, effect, JSON.stringify(input), nowMs, ttl ? nowMs + ttl * 1000 : null);
    }
    this.db.prepare("INSERT INTO effectabi_calls (effect, at_ms) VALUES (?, ?)").run(effect, nowMs);
    try {
      const result = await def.impl(input, ctx);
      if (key) this.db.prepare("UPDATE effectabi_idem SET status = 'done', result_json = ? WHERE key = ?").run(JSON.stringify(result ?? null), key);
      return { status: "executed", result, decision, idempotency_key: key, evidence: this.emit(c, ctx, decision, key, "executed", input, result, null) };
    } catch (e) {
      if (key) this.db.prepare("DELETE FROM effectabi_idem WHERE key = ?").run(key);
      const msg = e instanceof Error ? e.message : String(e);
      return { status: "failed", decision, idempotency_key: key, error: msg, evidence: this.emit(c, ctx, decision, key, "failed", input, undefined, msg.slice(0, 500)) };
    }
  }

  /** Runs the registered compensation for a completed execution and records it in the evidence chain. */
  async compensate(idempotencyKey: string, ctx: RunContext): Promise<EvidenceRecord> {
    const row = this.db.prepare("SELECT effect, status, input_json, result_json, compensated FROM effectabi_idem WHERE key = ?").get(idempotencyKey) as { effect: string; status: string; input_json: string; result_json: string | null; compensated: number } | undefined;
    if (!row || row.status !== "done") throw new EabiError("NOT_FOUND", "No completed execution for " + idempotencyKey + ".");
    if (row.compensated) throw new EabiError("ALREADY_COMPENSATED", idempotencyKey + " was already compensated.");
    const def = this.defs.get(row.effect)!;
    if (def.contract.reversibility.class === "irreversible") throw new EabiError("IRREVERSIBLE", row.effect + " is irreversible and has no compensation.");
    if (!def.compensate) throw new EabiError("NO_COMPENSATION", row.effect + " has no registered compensation handler.");
    const input = JSON.parse(row.input_json) as Input;
    const result = JSON.parse(row.result_json ?? "null") as JsonValue;
    await def.compensate(input, result);
    this.db.prepare("UPDATE effectabi_idem SET compensated = 1 WHERE key = ?").run(idempotencyKey);
    const decision: DecisionResult = { effect: row.effect, decision: "allow", reasons: [{ code: "COMPENSATION", decision: "allow", message: "Compensation " + (def.contract.reversibility.compensation ?? "handler") + " executed." }], contract_sha256: contractSha256(def.contract) };
    return this.emit(def.contract, ctx, decision, idempotencyKey, "compensated", input, result, null);
  }

  evidence(): EvidenceRecord[] {
    return (this.db.prepare("SELECT record_json FROM effectabi_evidence ORDER BY seq").all() as { record_json: string }[]).map((r) => JSON.parse(r.record_json) as EvidenceRecord);
  }

  verify() { return verifyEvidenceChain(this.evidence()); }

  close() { this.db.close(); }

  private emit(c: EffectContract, ctx: RunContext, d: DecisionResult, key: string | null, outcome: Outcome, input: Input, result: JsonValue | undefined, error: string | null): EvidenceRecord {
    const ev = collectEvidence(c, { input, context: ctx.context ?? {}, result });
    const comp = outcome === "compensated" ? (c.reversibility.compensation ?? "handler") : null;
    return this.emitRaw(c.id, c.version, contractSha256(c), ctx, d, key, outcome, input, ev, comp, error);
  }

  private emitRaw(effect: string, version: string, csha: string, ctx: RunContext, d: DecisionResult, key: string | null, outcome: Outcome, input: Input, evidence: { [key: string]: JsonValue }, compensation: string | null, error: string | null): EvidenceRecord {
    const last = this.db.prepare("SELECT record_json FROM effectabi_evidence ORDER BY seq DESC LIMIT 1").get() as { record_json: string } | undefined;
    const body: EvidenceBody = { at: this.now().toISOString(), effect, contract_version: version, contract_sha256: csha, agent: ctx.agent.id, decision: d.decision, reasons: d.reasons.map((r) => r.code), approved_by: d.decision === "approve" && outcome === "executed" ? ctx.approvedBy ?? null : null, idempotency_key: key, outcome, input_sha256: sha256Canonical(input), evidence, compensation, error };
    const rec = nextEvidence(last ? (JSON.parse(last.record_json) as EvidenceRecord) : undefined, body, this.opts.signingKey);
    this.db.prepare("INSERT INTO effectabi_evidence (seq, record_json) VALUES (?, ?)").run(rec.seq, JSON.stringify(rec));
    return rec;
  }
}

export const createRuntime = (opts: RuntimeOptions) => new EffectRuntime(opts);
