import { getRepository } from "@/server/context";
import { handler, json } from "@/server/security/http";

export const GET = handler(async () => json((await getRepository()).listEvidence()));
