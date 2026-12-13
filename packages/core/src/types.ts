import type { JsonValue } from "./crypto/jcs.js";

export type EffectKind = "payment" | "message" | "data" | "infra" | "api" | "identity" | "file";
export type Reversibility = "reversible" | "compensatable" | "irreversible";
export type IdempotencyStrategy = "key" | "natural" | "none";
export type ApprovalMode = "never" | "above_limit" | "always";
export type BlastRadius = "single" | "tenant" | "global";
export type CompareOp = "eq" | "neq" | "lt" | "lte" | "gt" | "gte" | "in" | "exists";

/** A guard evaluated against { input, context } before the effect may run. */
export interface Precondition { id: string; description: string; path: string; op: CompareOp; value?: JsonValue }

/** A numeric cap on one input field: above approve_above needs a human, above max is denied. */
export interface Cap { path: string; label: string; unit?: string; approve_above?: number; max: number }

/** effectabi.contract.v1: the portable side-effect contract for one effectful operation. */
export interface EffectContract {
  schema: "effectabi.contract.v1";
  id: string;
  version: string;
  title: string;
  description: string;
  kind: EffectKind;
  target: { system: string; operation: string };
  idempotency: { strategy: IdempotencyStrategy; key_template?: string; ttl_seconds?: number };
  reversibility: { class: Reversibility; compensation?: string; window_seconds?: number };
  preconditions: Precondition[];
  authorization: { scopes: string[]; approval: ApprovalMode };
  replay: { safe: boolean; notes?: string };
  limits: { blast_radius: BlastRadius; max_per_minute?: number; caps: Cap[] };
  evidence: { fields: string[]; redact?: string[] };
  input_schema?: { [key: string]: JsonValue };
}

/** effectabi.policy.v1: how a runtime turns contracts into allow / approve / deny. */
export interface Policy {
  schema: "effectabi.policy.v1";
  name: string;
  /** "always": every irreversible effect needs approval. "unless_bounded": allowed when the contract has caps and approval above_limit. */
  irreversible: "always" | "unless_bounded";
  require_idempotency: boolean;
  approval_blast_radius: BlastRadius[];
  approval_kinds: EffectKind[];
  deny_effects: string[];
  deny_kinds: EffectKind[];
  deny_lint_errors: boolean;
}

export type Decision = "allow" | "approve" | "deny";
export interface Reason { code: string; decision: Decision; message: string }
export interface DecisionResult { effect: string; decision: Decision; reasons: Reason[]; contract_sha256: string | null }

export interface Agent { id: string; scopes: string[] }
export interface EffectRequest { effect: string; input: { [key: string]: JsonValue }; note?: string }

/** effectabi.plan.v1: what an agent intends to do, evaluated before anything runs. */
export interface AgentPlan {
  schema: "effectabi.plan.v1";
  id: string;
  title: string;
  agent: Agent;
  context: { [key: string]: JsonValue };
  steps: EffectRequest[];
}

export type Severity = "error" | "warning";
export interface LintFinding { rule: string; severity: Severity; effect: string; message: string; path?: string }

export interface Signer { alg: "Ed25519"; key_id: string; public_key: string }

export type Outcome = "executed" | "replayed" | "blocked" | "pending_approval" | "failed" | "compensated";

/** effectabi.evidence.v1: one signed, hash-chained record per attempted execution. */
export interface EvidenceRecord {
  schema: "effectabi.evidence.v1";
  seq: number;
  prev_sha256: string | null;
  at: string;
  effect: string;
  contract_version: string;
  contract_sha256: string;
  agent: string;
  decision: Decision;
  reasons: string[];
  approved_by: string | null;
  idempotency_key: string | null;
  outcome: Outcome;
  input_sha256: string;
  evidence: { [key: string]: JsonValue };
  compensation: string | null;
  error: string | null;
  signer: Signer;
  signature?: string;
}
