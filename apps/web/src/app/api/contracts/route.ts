import { handler, json } from "@/server/security/http";
import { listEntries } from "@/server/services/registry";

export const GET = handler(async () => json({ contracts: listEntries() }));
