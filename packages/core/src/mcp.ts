import type { JsonValue } from "./crypto/jcs.js";
import { contractSha256 } from "./policy.js";
import type { EffectContract } from "./types.js";

export interface McpTool {
  name: string;
  title: string;
  description: string;
  inputSchema: { [key: string]: JsonValue };
  annotations: { title: string; readOnlyHint: boolean; destructiveHint: boolean; idempotentHint: boolean; openWorldHint: boolean };
  _meta: { [key: string]: JsonValue };
}

export function riskSummary(c: EffectContract): string {
  const parts: string[] = [];
  parts.push(c.reversibility.class === "irreversible" ? "IRREVERSIBLE" : c.reversibility.class === "compensatable" ? "compensatable via " + (c.reversibility.compensation ?? "?") : "reversible");
  parts.push(c.authorization.approval === "always" ? "human approval required on every call" : c.authorization.approval === "above_limit" ? "approval required above limits" : "no approval required");
  for (const cap of c.limits.caps) parts.push(cap.label + (cap.approve_above !== undefined ? " auto-runs up to " + cap.approve_above : "") + ", hard max " + cap.max + (cap.unit ? " " + cap.unit : ""));
  parts.push(c.idempotency.strategy === "none" ? (c.replay.safe ? "replay-safe" : "NOT idempotent; do not retry blindly") : "idempotent (" + c.idempotency.strategy + (c.idempotency.key_template ? ": " + c.idempotency.key_template : "") + ")");
  parts.push("blast radius " + c.limits.blast_radius);
  if (c.authorization.scopes.length) parts.push("scopes " + c.authorization.scopes.join(", "));
  return parts.join("; ");
}

/** Derives MCP tool definitions (annotations + description + _meta) so MCP clients see each tool's side-effect risk. */
export function toMcpTools(contracts: EffectContract[]): { tools: McpTool[] } {
  return {
    tools: [...contracts].sort((a, b) => a.id.localeCompare(b.id)).map((c) => ({
      name: c.id.replace(/\./g, "_"),
      title: c.title,
      description: c.description + "\n\nSide-effect contract (EffectABI " + c.id + "@" + c.version + "): " + riskSummary(c) + ".",
      inputSchema: c.input_schema ?? { type: "object" },
      annotations: {
        title: c.title,
        readOnlyHint: false,
        destructiveHint: c.reversibility.class !== "reversible",
        idempotentHint: c.idempotency.strategy !== "none" || c.replay.safe,
        openWorldHint: c.kind === "payment" || c.kind === "message" || c.kind === "api"
      },
      _meta: {
        "io.github.effectabi/contract": {
          id: c.id, version: c.version, sha256: contractSha256(c), kind: c.kind, reversibility: c.reversibility.class,
          approval: c.authorization.approval, scopes: c.authorization.scopes, blast_radius: c.limits.blast_radius, idempotency: c.idempotency.strategy
        }
      }
    }))
  };
}
