import type { AgentPlan, DecisionResult, EffectContract, Policy } from "./types.js";
import { decide } from "./policy.js";

export interface PlanStepResult extends DecisionResult { index: number; note?: string }
export interface PlanResult { plan_id: string; title: string; agent: string; steps: PlanStepResult[]; summary: { allow: number; approve: number; deny: number; total: number } }

/** Evaluates every intended step in order (counting per-effect calls for rate limits) without executing anything. */
export function evaluatePlan(plan: AgentPlan, contracts: EffectContract[], policy: Policy): PlanResult {
  const byId = new Map(contracts.map((c) => [c.id, c]));
  const counts = new Map<string, number>();
  const steps = plan.steps.map((s, index) => {
    const d = decide(byId.get(s.effect), s, plan.agent, policy, { context: plan.context, recentCount: counts.get(s.effect) ?? 0 });
    if (d.decision !== "deny") counts.set(s.effect, (counts.get(s.effect) ?? 0) + 1);
    return { index, ...(s.note ? { note: s.note } : {}), ...d };
  });
  const n = (k: string) => steps.filter((s) => s.decision === k).length;
  return { plan_id: plan.id, title: plan.title, agent: plan.agent.id, steps, summary: { allow: n("allow"), approve: n("approve"), deny: n("deny"), total: steps.length } };
}
