import type { Agent, Decision, DecisionResult, EffectContract, EffectRequest, Policy, Precondition, Reason } from "./types.js";
import type { JsonValue } from "./crypto/jcs.js";
import { artifactSha256 } from "./crypto/hash.js";
import { lintContract } from "./lint.js";
import { getPath, globMatch } from "./util.js";

export const DEFAULT_POLICY: Policy = {
  schema: "effectabi.policy.v1",
  name: "default",
  irreversible: "unless_bounded",
  require_idempotency: true,
  approval_blast_radius: ["global"],
  approval_kinds: [],
  deny_effects: [],
  deny_kinds: [],
  deny_lint_errors: true
};

export const contractSha256 = (c: EffectContract) => artifactSha256(c);

function cmp(op: Precondition["op"], actual: JsonValue | undefined, expected: JsonValue | undefined): boolean {
  switch (op) {
    case "exists": return actual !== undefined && actual !== null;
    case "eq": return JSON.stringify(actual) === JSON.stringify(expected);
    case "neq": return JSON.stringify(actual) !== JSON.stringify(expected);
    case "in": return Array.isArray(expected) && expected.some((x) => JSON.stringify(x) === JSON.stringify(actual));
    default: {
      if (typeof actual !== "number" || typeof expected !== "number") return false;
      return op === "lt" ? actual < expected : op === "lte" ? actual <= expected : op === "gt" ? actual > expected : actual >= expected;
    }
  }
}

export function checkPreconditions(c: EffectContract, scope: { input: unknown; context: unknown }): Precondition[] {
  return c.preconditions.filter((p) => !cmp(p.op, getPath(scope, p.path), p.value));
}

export interface DecideOptions { context?: { [key: string]: JsonValue }; recentCount?: number }

/**
 * The decision procedure. Deny rules win over approval rules, which win over allow.
 * It is pure and deterministic: the same contract, request, agent, policy and counters always give the same answer.
 */
export function decide(contract: EffectContract | undefined, req: EffectRequest, agent: Agent, policy: Policy, opts: DecideOptions = {}): DecisionResult {
  const reasons: Reason[] = [];
  const add = (code: string, decision: Decision, message: string) => reasons.push({ code, decision, message });
  if (!contract) {
    add("UNKNOWN_EFFECT", "deny", "No contract is registered for " + req.effect + ". Undeclared effects never run.");
    return { effect: req.effect, decision: "deny", reasons, contract_sha256: null };
  }
  const c = contract;
  const scope = { input: req.input, context: opts.context ?? {} };
  if (policy.deny_effects.some((g) => globMatch(g, c.id))) add("POLICY_DENY_EFFECT", "deny", "Policy " + policy.name + " denies " + c.id + ".");
  if (policy.deny_kinds.includes(c.kind)) add("POLICY_DENY_KIND", "deny", "Policy " + policy.name + " denies all " + c.kind + " effects.");
  if (policy.deny_lint_errors) {
    const errs = lintContract(c).filter((x) => x.severity === "error");
    if (errs.length) add("UNSAFE_CONTRACT", "deny", "Contract fails lint: " + errs.map((x) => x.rule).join(", ") + ".");
  }
  const missing = c.authorization.scopes.filter((s) => !agent.scopes.includes(s));
  if (missing.length) add("MISSING_SCOPE", "deny", "Agent " + agent.id + " lacks scope " + missing.join(", ") + ".");
  for (const p of checkPreconditions(c, scope)) add("PRECONDITION_FAILED", "deny", p.description + " (" + p.path + " " + p.op + (p.value !== undefined ? " " + JSON.stringify(p.value) : "") + ").");
  for (const cap of c.limits.caps) {
    const v = getPath(scope, cap.path);
    if (typeof v !== "number") { add("CAP_FIELD_MISSING", "deny", cap.label + " (" + cap.path + ") must be a number."); continue; }
    const u = cap.unit ? " " + cap.unit : "";
    if (v > cap.max) add("CAP_EXCEEDED", "deny", cap.label + " " + v + u + " exceeds the hard cap of " + cap.max + u + ".");
    else if (cap.approve_above !== undefined && v > cap.approve_above) add("ABOVE_APPROVAL_THRESHOLD", "approve", cap.label + " " + v + u + " is above the auto-run threshold of " + cap.approve_above + u + ".");
  }
  if (c.limits.max_per_minute !== undefined && (opts.recentCount ?? 0) >= c.limits.max_per_minute) add("RATE_LIMITED", "deny", "Already ran " + (opts.recentCount ?? 0) + " times this minute (limit " + c.limits.max_per_minute + ").");
  if (c.authorization.approval === "always") add("APPROVAL_ALWAYS", "approve", "The contract requires a human approval for every call.");
  if (c.reversibility.class === "irreversible") {
    const bounded = c.authorization.approval === "above_limit" && c.limits.caps.some((x) => x.approve_above !== undefined);
    if (policy.irreversible === "always" || (!bounded && c.authorization.approval !== "always")) add("IRREVERSIBLE", "approve", "Irreversible and " + (policy.irreversible === "always" ? "policy requires approval for all irreversible effects." : "not bounded by an approval threshold."));
  }
  if (policy.approval_blast_radius.includes(c.limits.blast_radius)) add("BLAST_RADIUS", "approve", "Blast radius \"" + c.limits.blast_radius + "\" needs approval under policy " + policy.name + ".");
  if (policy.approval_kinds.includes(c.kind)) add("KIND_NEEDS_APPROVAL", "approve", "Policy " + policy.name + " requires approval for " + c.kind + " effects.");
  if (policy.require_idempotency && c.idempotency.strategy === "none" && !c.replay.safe) add("NOT_REPLAY_SAFE", "approve", "No idempotency and not replay-safe: a retry could run it twice.");
  const decision: Decision = reasons.some((r) => r.decision === "deny") ? "deny" : reasons.some((r) => r.decision === "approve") ? "approve" : "allow";
  if (decision === "allow") add("WITHIN_CONTRACT", "allow", describeSafety(c));
  return { effect: c.id, decision, reasons, contract_sha256: contractSha256(c) };
}

export function describeSafety(c: EffectContract): string {
  const idem = c.idempotency.strategy === "none" ? "replay-safe" : "idempotent (" + c.idempotency.strategy + ")";
  return "Within contract: " + c.reversibility.class + ", " + idem + ", scoped, inside every cap.";
}
