import { verifyEvidenceChain } from "@effectabi/core";
import { handler, HttpError, json, rateLimit, readJsonBody } from "@/server/security/http";

export const POST = handler(async (req: Request) => {
  rateLimit(req, "verify", 120);
  const body = await readJsonBody(req, 4 * 1024 * 1024);
  if (!Array.isArray(body)) throw new HttpError(422, "INVALID_CHAIN", "Expected a JSON array of effectabi.evidence.v1 records.");
  if (body.length > 10_000) throw new HttpError(413, "CHAIN_TOO_LONG", "At most 10,000 records per request.");
  return json(verifyEvidenceChain(body));
});
