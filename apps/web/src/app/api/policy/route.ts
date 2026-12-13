import { validatePolicy } from "@effectabi/core";
import { getRepository } from "@/server/context";
import { handler, HttpError, json, rateLimit, readJsonBody, requireAdmin } from "@/server/security/http";
import { nowIso } from "@/server/security/crypto";
import { currentPolicy } from "@/server/services/registry";

export const GET = handler(async () => json({ policy: currentPolicy(await getRepository()) }));

export const PUT = handler(async (req: Request) => {
  rateLimit(req, "policy", 30);
  requireAdmin(req);
  const body = await readJsonBody(req, 32 * 1024);
  const v = validatePolicy(body);
  if (!v.valid) throw new HttpError(422, "INVALID_POLICY", "Policy does not match effectabi.policy.v1.", v.errors);
  const repo = await getRepository();
  repo.savePolicy(v.policy, nowIso());
  return json({ policy: v.policy });
});
