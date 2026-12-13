import type { EffectContract, Policy, AgentPlan } from "./types.js";
import { isObject } from "./util.js";

export const KINDS = ["payment", "message", "data", "infra", "api", "identity", "file"] as const;
export const OPS = ["eq", "neq", "lt", "lte", "gt", "gte", "in", "exists"] as const;
const ID = "^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$";
const PATH = "^(input|context)(\\.[A-Za-z0-9_]+)+$";

/** JSON Schema (draft 2020-12) for effectabi.contract.v1. validateContract() below enforces the same rules without dependencies. */
export const CONTRACT_JSON_SCHEMA = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: "https://github.com/zelfinberg-cloud/effectabi/schema/effect-contract.v1.json",
  title: "EffectABI effect contract v1",
  type: "object",
  additionalProperties: false,
  required: ["schema", "id", "version", "title", "description", "kind", "target", "idempotency", "reversibility", "preconditions", "authorization", "replay", "limits", "evidence"],
  properties: {
    schema: { const: "effectabi.contract.v1" },
    id: { type: "string", pattern: ID, maxLength: 120 },
    version: { type: "string", pattern: "^\\d+\\.\\d+\\.\\d+$" },
    title: { type: "string", minLength: 1, maxLength: 120 },
    description: { type: "string", maxLength: 2000 },
    kind: { enum: [...KINDS] },
    target: { type: "object", additionalProperties: false, required: ["system", "operation"], properties: { system: { type: "string", minLength: 1 }, operation: { type: "string", minLength: 1 } } },
    idempotency: { type: "object", additionalProperties: false, required: ["strategy"], properties: { strategy: { enum: ["key", "natural", "none"] }, key_template: { type: "string" }, ttl_seconds: { type: "integer", minimum: 1 } } },
    reversibility: { type: "object", additionalProperties: false, required: ["class"], properties: { class: { enum: ["reversible", "compensatable", "irreversible"] }, compensation: { type: "string", pattern: ID }, window_seconds: { type: "integer", minimum: 1 } } },
    preconditions: { type: "array", items: { type: "object", additionalProperties: false, required: ["id", "description", "path", "op"], properties: { id: { type: "string" }, description: { type: "string" }, path: { type: "string", pattern: PATH }, op: { enum: [...OPS] }, value: {} } } },
    authorization: { type: "object", additionalProperties: false, required: ["scopes", "approval"], properties: { scopes: { type: "array", items: { type: "string", minLength: 1 } }, approval: { enum: ["never", "above_limit", "always"] } } },
    replay: { type: "object", additionalProperties: false, required: ["safe"], properties: { safe: { type: "boolean" }, notes: { type: "string" } } },
    limits: { type: "object", additionalProperties: false, required: ["blast_radius", "caps"], properties: { blast_radius: { enum: ["single", "tenant", "global"] }, max_per_minute: { type: "integer", minimum: 1 }, caps: { type: "array", items: { type: "object", additionalProperties: false, required: ["path", "label", "max"], properties: { path: { type: "string", pattern: PATH }, label: { type: "string" }, unit: { type: "string" }, approve_above: { type: "number" }, max: { type: "number" } } } } } },
    evidence: { type: "object", additionalProperties: false, required: ["fields"], properties: { fields: { type: "array", items: { type: "string", pattern: "^(input|context|result)(\\.[A-Za-z0-9_]+)+$" } }, redact: { type: "array", items: { type: "string" } } } },
    input_schema: { type: "object" }
  }
} as const;

export interface SchemaError { path: string; message: string }

type Check = (v: unknown, path: string, errs: SchemaError[]) => void;
const str = (opts: { pattern?: string; min?: number; max?: number } = {}): Check => (v, p, e) => {
  if (typeof v !== "string") return void e.push({ path: p, message: "must be a string" });
  if (opts.min !== undefined && v.length < opts.min) e.push({ path: p, message: "must not be empty" });
  if (opts.max !== undefined && v.length > opts.max) e.push({ path: p, message: "must be at most " + opts.max + " characters" });
  if (opts.pattern && !new RegExp(opts.pattern).test(v)) e.push({ path: p, message: "must match " + opts.pattern });
};
const oneOf = (vals: readonly unknown[]): Check => (v, p, e) => { if (!vals.includes(v)) e.push({ path: p, message: "must be one of " + vals.join(", ") }); };
const bool: Check = (v, p, e) => { if (typeof v !== "boolean") e.push({ path: p, message: "must be a boolean" }); };
const num = (int = false, min?: number): Check => (v, p, e) => {
  if (typeof v !== "number" || !Number.isFinite(v) || (int && !Number.isInteger(v))) return void e.push({ path: p, message: int ? "must be an integer" : "must be a number" });
  if (min !== undefined && v < min) e.push({ path: p, message: "must be >= " + min });
};
const arr = (item: Check): Check => (v, p, e) => { if (!Array.isArray(v)) return void e.push({ path: p, message: "must be an array" }); v.forEach((x, i) => item(x, p + "/" + i, e)); };
const any: Check = () => {};
const obj = (req: Record<string, Check>, opt: Record<string, Check> = {}): Check => (v, p, e) => {
  if (!isObject(v)) return void e.push({ path: p, message: "must be an object" });
  for (const [k, c] of Object.entries(req)) { if (!(k in v)) e.push({ path: p + "/" + k, message: "is required" }); else c(v[k], p + "/" + k, e); }
  for (const k of Object.keys(v)) { if (k in req) continue; if (k in opt) opt[k]!(v[k], p + "/" + k, e); else e.push({ path: p + "/" + k, message: "is not allowed" }); }
};

const contractCheck = obj({
  schema: oneOf(["effectabi.contract.v1"]), id: str({ pattern: ID, max: 120 }), version: str({ pattern: "^\\d+\\.\\d+\\.\\d+$" }), title: str({ min: 1, max: 120 }), description: str({ max: 2000 }),
  kind: oneOf(KINDS), target: obj({ system: str({ min: 1 }), operation: str({ min: 1 }) }),
  idempotency: obj({ strategy: oneOf(["key", "natural", "none"]) }, { key_template: str(), ttl_seconds: num(true, 1) }),
  reversibility: obj({ class: oneOf(["reversible", "compensatable", "irreversible"]) }, { compensation: str({ pattern: ID }), window_seconds: num(true, 1) }),
  preconditions: arr(obj({ id: str({ min: 1 }), description: str(), path: str({ pattern: PATH }), op: oneOf(OPS) }, { value: any })),
  authorization: obj({ scopes: arr(str({ min: 1 })), approval: oneOf(["never", "above_limit", "always"]) }),
  replay: obj({ safe: bool }, { notes: str() }),
  limits: obj({ blast_radius: oneOf(["single", "tenant", "global"]), caps: arr(obj({ path: str({ pattern: PATH }), label: str(), max: num() }, { unit: str(), approve_above: num() })) }, { max_per_minute: num(true, 1) }),
  evidence: obj({ fields: arr(str({ pattern: "^(input|context|result)(\\.[A-Za-z0-9_]+)+$" })) }, { redact: arr(str()) })
}, { input_schema: (v, p, e) => { if (!isObject(v)) e.push({ path: p, message: "must be an object" }); } });

export function validateContract(v: unknown): { valid: true; contract: EffectContract } | { valid: false; errors: SchemaError[] } {
  const errors: SchemaError[] = [];
  contractCheck(v, "", errors);
  return errors.length ? { valid: false, errors } : { valid: true, contract: v as EffectContract };
}

const policyCheck = obj({
  schema: oneOf(["effectabi.policy.v1"]), name: str({ min: 1, max: 80 }), irreversible: oneOf(["always", "unless_bounded"]), require_idempotency: bool,
  approval_blast_radius: arr(oneOf(["single", "tenant", "global"])), approval_kinds: arr(oneOf(KINDS)), deny_effects: arr(str({ min: 1, max: 120 })), deny_kinds: arr(oneOf(KINDS)), deny_lint_errors: bool
});
export function validatePolicy(v: unknown): { valid: true; policy: Policy } | { valid: false; errors: SchemaError[] } {
  const errors: SchemaError[] = [];
  policyCheck(v, "", errors);
  return errors.length ? { valid: false, errors } : { valid: true, policy: v as Policy };
}

const planCheck = obj({
  schema: oneOf(["effectabi.plan.v1"]), id: str({ min: 1 }), title: str({ min: 1 }), agent: obj({ id: str({ min: 1 }), scopes: arr(str({ min: 1 })) }),
  context: (v, p, e) => { if (!isObject(v)) e.push({ path: p, message: "must be an object" }); },
  steps: arr(obj({ effect: str({ min: 1 }), input: (v, p, e) => { if (!isObject(v)) e.push({ path: p, message: "must be an object" }); } }, { note: str() }))
});
export function validatePlan(v: unknown): { valid: true; plan: AgentPlan } | { valid: false; errors: SchemaError[] } {
  const errors: SchemaError[] = [];
  planCheck(v, "", errors);
  return errors.length ? { valid: false, errors } : { valid: true, plan: v as AgentPlan };
}
