import { toMcpTools } from "@effectabi/core";
import { handler, json } from "@/server/security/http";
import { contracts } from "@/server/services/registry";

/** MCP tool definitions with risk annotations derived from every registered contract. */
export const GET = handler(async () => json(toMcpTools(contracts())));
