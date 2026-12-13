import { getRepository } from "@/server/context";
import { handler, json } from "@/server/security/http";
import { contracts } from "@/server/services/registry";

export const GET = handler(async () => {
  const repo = await getRepository();
  return json({ status: "ok", contracts: contracts().length, evidence: repo.listEvidence().length, version: "0.1.0" });
});
