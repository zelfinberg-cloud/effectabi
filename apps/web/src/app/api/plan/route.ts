import { evaluatePlan, validatePlan } from "@effectabi/core";
import { getRepository } from "@/server/context";
import { handler, HttpError, json, rateLimit, readJsonBody } from "@/server/security/http";
import { contracts, currentPolicy } from "@/server/services/registry";

/** Evaluates an agent plan against the registry and the current policy. Pure: nothing is executed or stored. */
export const POST = handler(async (req: Request) => {
  rateLimit(req, "plan", 240);
  const body = await readJsonBody(req, 256 * 1024);
  const v = validatePlan(body);
  if (!v.valid) throw new HttpError(422, "INVALID_PLAN", "Plan does not match effectabi.plan.v1.", v.errors.slice(0, 20));
  if (v.plan.steps.length > 200) throw new HttpError(422, "PLAN_TOO_LONG", "A plan may have at most 200 steps.");
  const policy = currentPolicy(await getRepository());
  return json({ result: evaluatePlan(v.plan, contracts(), policy), policy: policy.name });
});
