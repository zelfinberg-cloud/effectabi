import type { EffectContract, LintFinding } from "./types.js";
import { validateContract } from "./schema.js";

export const LINT_RULES: Record<string, { severity: "error" | "warning"; title: string }> = {
  "EA001": { severity: "error", title: "Contract does not match effectabi.contract.v1" },
  "EA002": { severity: "error", title: "Irreversible effect can run without any approval" },
  "EA003": { severity: "error", title: "Compensatable effect names no compensation action" },
  "EA004": { severity: "error", title: "Key idempotency without a key_template" },
  "EA005": { severity: "error", title: "Effect requires no authorization scope" },
  "EA006": { severity: "error", title: "Global blast radius without mandatory approval" },
  "EA007": { severity: "error", title: "Duplicate effect id" },
  "EA008": { severity: "error", title: "Compensation refers to an unknown effect" },
  "EA101": { severity: "warning", title: "Claims replay safety without idempotency" },
  "EA102": { severity: "warning", title: "Money or messaging effect without caps" },
  "EA103": { severity: "warning", title: "No evidence fields declared" },
  "EA104": { severity: "warning", title: "above_limit approval but no cap sets approve_above" },
  "EA105": { severity: "warning", title: "No rate limit (max_per_minute)" }
};

function f(rule: string, effect: string, message: string, path?: string): LintFinding {
  return { rule, severity: LINT_RULES[rule]!.severity, effect, message, ...(path ? { path } : {}) };
}

/** Lints one already-valid contract. */
export function lintContract(c: EffectContract, known?: Set<string>): LintFinding[] {
  const out: LintFinding[] = [];
  const r = c.reversibility.class;
  if (r === "irreversible" && c.authorization.approval === "never") out.push(f("EA002", c.id, "Irreversible effect with approval \"never\": an agent could run it unattended with no way back. Use \"always\" or \"above_limit\" with caps.", "/authorization/approval"));
  if (r === "compensatable" && !c.reversibility.compensation) out.push(f("EA003", c.id, "Declare reversibility.compensation (the effect id that undoes this one).", "/reversibility/compensation"));
  if (c.idempotency.strategy === "key" && !c.idempotency.key_template) out.push(f("EA004", c.id, "Strategy \"key\" needs idempotency.key_template, e.g. \"{input.order_id}\".", "/idempotency/key_template"));
  if (!c.authorization.scopes.length) out.push(f("EA005", c.id, "Any caller could run this effect. Declare at least one scope.", "/authorization/scopes"));
  if (c.limits.blast_radius === "global" && c.authorization.approval !== "always") out.push(f("EA006", c.id, "Effects that touch every tenant must require approval \"always\".", "/limits/blast_radius"));
  if (known && c.reversibility.compensation && !known.has(c.reversibility.compensation)) out.push(f("EA008", c.id, "Compensation " + c.reversibility.compensation + " is not defined in this registry.", "/reversibility/compensation"));
  if (c.replay.safe && c.idempotency.strategy === "none") out.push(f("EA101", c.id, "replay.safe is true but there is no idempotency strategy; make sure the target itself deduplicates.", "/replay/safe"));
  if ((c.kind === "payment" || c.kind === "message") && !c.limits.caps.length) out.push(f("EA102", c.id, "Add a cap (amount or recipients) so one call cannot do unbounded damage.", "/limits/caps"));
  if (!c.evidence.fields.length) out.push(f("EA103", c.id, "Evidence records will only contain hashes. Declare fields such as input.order_id.", "/evidence/fields"));
  if (c.authorization.approval === "above_limit" && !c.limits.caps.some((x) => x.approve_above !== undefined)) out.push(f("EA104", c.id, "approval \"above_limit\" has no threshold; set approve_above on a cap.", "/limits/caps"));
  if (!c.limits.max_per_minute && r !== "reversible") out.push(f("EA105", c.id, "Set limits.max_per_minute to bound runaway loops.", "/limits/max_per_minute"));
  return out;
}

export interface LintReport { findings: LintFinding[]; errors: number; warnings: number; contracts: EffectContract[] }

/** Validates and lints a set of raw contract documents (e.g. every *.effect.json in a repo). */
export function lintAll(docs: { source: string; value: unknown }[]): LintReport {
  const findings: LintFinding[] = [];
  const contracts: EffectContract[] = [];
  for (const d of docs) {
    const v = validateContract(d.value);
    if (!v.valid) {
      const id = typeof (d.value as { id?: unknown })?.id === "string" ? (d.value as { id: string }).id : d.source;
      for (const e of v.errors.slice(0, 20)) findings.push(f("EA001", id, (e.path || "/") + " " + e.message + " (" + d.source + ")", e.path));
    } else contracts.push(v.contract);
  }
  const seen = new Set<string>();
  for (const c of contracts) { if (seen.has(c.id)) findings.push(f("EA007", c.id, "Defined more than once.")); seen.add(c.id); }
  for (const c of contracts) findings.push(...lintContract(c, seen));
  return { findings, errors: findings.filter((x) => x.severity === "error").length, warnings: findings.filter((x) => x.severity === "warning").length, contracts };
}
