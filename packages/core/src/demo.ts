import type { JsonValue } from "./crypto/jcs.js";
import { DEMO_KEY } from "./evidence.js";
import { createRuntime } from "./runtime.js";
import { sha256Hex } from "./crypto/hash.js";
import type { AgentPlan, EffectContract, EvidenceRecord, Policy } from "./types.js";

/*
 * SAMPLE DATA. "Harbor & Pine" is a fictional outdoor-gear shop and every agent, customer, charge and email below is
 * simulated. Nothing here calls a real service.
 */

const base = { schema: "effectabi.contract.v1" as const, version: "1.0.0" };
export const SAMPLE_CONTRACTS: EffectContract[] = [
  { ...base, id: "crm.update_contact", title: "Update CRM contact", description: "Updates profile fields on one customer record in the (simulated) CRM.", kind: "data", target: { system: "crm.sample", operation: "PATCH /contacts/{id}" },
    idempotency: { strategy: "natural" }, reversibility: { class: "reversible", window_seconds: 2592000 },
    preconditions: [{ id: "contact", description: "A contact id is provided", path: "input.contact_id", op: "exists" }],
    authorization: { scopes: ["crm:write"], approval: "never" }, replay: { safe: true, notes: "PATCH with the same fields converges to the same state." },
    limits: { blast_radius: "single", caps: [] }, evidence: { fields: ["input.contact_id", "input.fields"], redact: ["input.fields"] },
    input_schema: { type: "object", required: ["contact_id", "fields"], properties: { contact_id: { type: "string" }, fields: { type: "object" } } } },
  { ...base, id: "payments.refund_charge", title: "Refund a card charge", description: "Refunds all or part of a captured card charge through the (simulated) payment processor.", kind: "payment", target: { system: "payments.sample", operation: "POST /v1/refunds" },
    idempotency: { strategy: "key", key_template: "{input.charge_id}:{input.amount_cents}", ttl_seconds: 86400 }, reversibility: { class: "irreversible" },
    preconditions: [
      { id: "order-state", description: "Order is delivered, late or lost", path: "context.order.status", op: "in", value: ["delivered", "late", "lost"] },
      { id: "positive", description: "Refund amount is positive", path: "input.amount_cents", op: "gt", value: 0 }
    ],
    authorization: { scopes: ["payments:refund"], approval: "above_limit" }, replay: { safe: false, notes: "Safe only through the idempotency key." },
    limits: { blast_radius: "single", max_per_minute: 10, caps: [{ path: "input.amount_cents", label: "Refund amount", unit: "cents", approve_above: 5000, max: 50000 }] },
    evidence: { fields: ["input.charge_id", "input.amount_cents", "input.reason", "result.refund_id"] },
    input_schema: { type: "object", required: ["charge_id", "amount_cents", "reason"], properties: { charge_id: { type: "string" }, amount_cents: { type: "integer", minimum: 1 }, reason: { type: "string" } } } },
  { ...base, id: "messaging.send_email", title: "Send transactional email", description: "Sends a templated email to one or more recipients through the (simulated) email provider.", kind: "message", target: { system: "email.sample", operation: "POST /send" },
    idempotency: { strategy: "key", key_template: "{input.message_id}", ttl_seconds: 604800 }, reversibility: { class: "irreversible" },
    preconditions: [{ id: "template", description: "An approved template is used", path: "input.template", op: "in", value: ["order_update", "refund_issued", "goodwill_credit"] }],
    authorization: { scopes: ["email:send"], approval: "above_limit" }, replay: { safe: false },
    limits: { blast_radius: "tenant", max_per_minute: 30, caps: [{ path: "input.recipient_count", label: "Recipients", approve_above: 5, max: 500 }] },
    evidence: { fields: ["input.template", "input.recipient_count", "input.to", "result.message_id"], redact: ["input.to"] },
    input_schema: { type: "object", required: ["message_id", "template", "to", "recipient_count"], properties: { message_id: { type: "string" }, template: { type: "string" }, to: { type: "array", items: { type: "string" } }, recipient_count: { type: "integer" } } } },
  { ...base, id: "data.delete_rows", title: "Delete rows", description: "Deletes rows matching a reviewed filter from one table of the (simulated) tenant database.", kind: "data", target: { system: "db.sample", operation: "DELETE FROM {table} WHERE ..." },
    idempotency: { strategy: "key", key_template: "{input.table}:{input.filter_sha256}" }, reversibility: { class: "irreversible" },
    preconditions: [{ id: "backup", description: "A fresh backup exists", path: "context.backup.status", op: "eq", value: "fresh" }],
    authorization: { scopes: ["data:delete"], approval: "always" }, replay: { safe: true, notes: "Deleting already-deleted rows is a no-op." },
    limits: { blast_radius: "tenant", max_per_minute: 2, caps: [{ path: "input.row_count", label: "Rows", approve_above: 0, max: 1000 }] },
    evidence: { fields: ["input.table", "input.filter_sha256", "input.row_count"] } },
  { ...base, id: "infra.scale_service", title: "Scale a service", description: "Sets the replica count of one (simulated) service deployment.", kind: "infra", target: { system: "cluster.sample", operation: "PATCH /deployments/{name}/scale" },
    idempotency: { strategy: "natural" }, reversibility: { class: "reversible", window_seconds: 86400 },
    preconditions: [{ id: "min", description: "At least one replica stays up", path: "input.replicas", op: "gte", value: 1 }],
    authorization: { scopes: ["infra:scale"], approval: "never" }, replay: { safe: true },
    limits: { blast_radius: "tenant", caps: [{ path: "input.replicas", label: "Replicas", approve_above: 8, max: 20 }] },
    evidence: { fields: ["input.service", "input.replicas"] } },
  { ...base, id: "api.create_webhook", title: "Register a webhook", description: "Registers an outbound webhook endpoint with a (simulated) partner API.", kind: "api", target: { system: "partner.sample", operation: "POST /webhooks" },
    idempotency: { strategy: "key", key_template: "{input.url}" }, reversibility: { class: "compensatable", compensation: "api.delete_webhook", window_seconds: 604800 },
    preconditions: [{ id: "https", description: "Endpoint is registered by URL", path: "input.url", op: "exists" }],
    authorization: { scopes: ["webhooks:write"], approval: "never" }, replay: { safe: false },
    limits: { blast_radius: "single", max_per_minute: 5, caps: [] }, evidence: { fields: ["input.url", "input.events", "result.webhook_id"] } },
  { ...base, id: "api.delete_webhook", title: "Delete a webhook", description: "Removes a webhook endpoint from the (simulated) partner API.", kind: "api", target: { system: "partner.sample", operation: "DELETE /webhooks/{id}" },
    idempotency: { strategy: "key", key_template: "{input.webhook_id}" }, reversibility: { class: "compensatable", compensation: "api.create_webhook" },
    preconditions: [], authorization: { scopes: ["webhooks:write"], approval: "never" }, replay: { safe: true },
    limits: { blast_radius: "single", max_per_minute: 5, caps: [] }, evidence: { fields: ["input.webhook_id"] } },
  { ...base, id: "data.purge_tenant", title: "Purge tenant (deliberately unsafe sample)", description: "Drops every table for a tenant. This sample contract is intentionally unsafe so the linter has something to catch.", kind: "data", target: { system: "db.sample", operation: "DROP SCHEMA {tenant} CASCADE" },
    idempotency: { strategy: "none" }, reversibility: { class: "irreversible" }, preconditions: [],
    authorization: { scopes: [], approval: "never" }, replay: { safe: true },
    limits: { blast_radius: "global", caps: [] }, evidence: { fields: [] } }
];

export const DEMO_POLICY: Policy = {
  schema: "effectabi.policy.v1",
  name: "harbor-pine-production",
  irreversible: "unless_bounded",
  require_idempotency: true,
  approval_blast_radius: ["global"],
  approval_kinds: [],
  deny_effects: ["data.purge_*"],
  deny_kinds: [],
  deny_lint_errors: true
};

export const SAMPLE_PLANS: AgentPlan[] = [
  { schema: "effectabi.plan.v1", id: "support-late-order", title: "Support agent: resolve late order HP-1042", agent: { id: "sample:support-agent", scopes: ["crm:write", "payments:refund", "email:send"] },
    context: { order: { id: "HP-1042", status: "late", total_cents: 12900 } },
    steps: [
      { effect: "crm.update_contact", input: { contact_id: "cus_sample_0193", fields: { preferred_channel: "email" } }, note: "Record the customer's preference" },
      { effect: "payments.refund_charge", input: { charge_id: "ch_sample_7f3a", amount_cents: 3500, reason: "late_delivery" }, note: "Partial refund for the late delivery" },
      { effect: "messaging.send_email", input: { message_id: "msg_sample_1042", template: "refund_issued", to: ["dana@customer.example"], recipient_count: 1 }, note: "Tell the customer" }
    ] },
  { schema: "effectabi.plan.v1", id: "billing-goodwill-batch", title: "Billing agent: goodwill credits after an outage", agent: { id: "sample:billing-agent", scopes: ["payments:refund", "email:send"] },
    context: { order: { id: "batch-outage-11", status: "delivered" }, backup: { status: "fresh" } },
    steps: [
      { effect: "payments.refund_charge", input: { charge_id: "ch_sample_91bd", amount_cents: 12000, reason: "goodwill" }, note: "Above the auto-run threshold" },
      { effect: "payments.refund_charge", input: { charge_id: "ch_sample_22c0", amount_cents: 80000, reason: "goodwill" }, note: "Model hallucinated an extra zero" },
      { effect: "messaging.send_email", input: { message_id: "msg_sample_outage", template: "goodwill_credit", to: ["list:affected-customers"], recipient_count: 40 }, note: "Bulk apology" },
      { effect: "data.delete_rows", input: { table: "sessions", filter_sha256: "3f1c0de2", row_count: 220 }, note: "Clean up stale sessions" }
    ] },
  { schema: "effectabi.plan.v1", id: "ops-cleanup", title: "Ops agent: weekend cleanup", agent: { id: "sample:ops-agent", scopes: ["infra:scale", "data:delete", "webhooks:write", "data:admin"] },
    context: { backup: { status: "stale", age_hours: 52 } },
    steps: [
      { effect: "infra.scale_service", input: { service: "storefront", replicas: 4 }, note: "Scale down for the weekend" },
      { effect: "api.create_webhook", input: { url: "https://hooks.partner.example/harbor-pine", events: ["order.shipped"] }, note: "Partner integration" },
      { effect: "data.delete_rows", input: { table: "audit_log", filter_sha256: "9a77b210", row_count: 600 }, note: "Trim old audit rows" },
      { effect: "data.purge_tenant", input: { tenant: "t_sample_trial_42" }, note: "Remove an expired trial" },
      { effect: "billing.cancel_subscription", input: { subscription: "sub_sample_1" }, note: "Not declared anywhere" }
    ] }
];

const simId = (prefix: string, seed: unknown) => prefix + "_sim_" + sha256Hex(JSON.stringify(seed)).slice(0, 10);

/**
 * Builds the deterministic sample evidence chain by really running the reference runtime (in memory) with simulated
 * effect implementations, a fixed clock and the public demo key.
 */
export async function buildSampleEvidence(): Promise<EvidenceRecord[]> {
  let t = Date.parse("2026-12-13T15:00:00.000Z");
  const rt = createRuntime({ policy: DEMO_POLICY, signingKey: DEMO_KEY.privateKey, now: () => new Date(t) });
  const byId = new Map(SAMPLE_CONTRACTS.map((c) => [c.id, c]));
  const sim = (id: string, prefix: string) => rt.define(byId.get(id)!, (input) => ({ [prefix + "_id"]: simId(prefix, input), simulated: true } as JsonValue), { compensate: () => undefined });
  const update = sim("crm.update_contact", "contact");
  const refund = sim("payments.refund_charge", "refund");
  const email = sim("messaging.send_email", "message");
  const webhook = sim("api.create_webhook", "webhook");
  sim("data.purge_tenant", "purge");
  const [p1, p2, p3] = SAMPLE_PLANS as [AgentPlan, AgentPlan, AgentPlan];
  const tick = () => { t += 47_000; };
  const s = (p: AgentPlan, i: number) => p.steps[i]!.input;
  await update(s(p1, 0), { agent: p1.agent, context: p1.context }); tick();
  await refund(s(p1, 1), { agent: p1.agent, context: p1.context }); tick();
  await email(s(p1, 2), { agent: p1.agent, context: p1.context }); tick();
  await refund(s(p1, 1), { agent: p1.agent, context: p1.context }); tick();
  await refund(s(p2, 0), { agent: p2.agent, context: p2.context }); tick();
  await refund(s(p2, 0), { agent: p2.agent, context: p2.context, approvedBy: "sample:reviewer@harborpine.example" }); tick();
  await refund(s(p2, 1), { agent: p2.agent, context: p2.context }); tick();
  const wh = await webhook(s(p3, 1), { agent: p3.agent, context: p3.context }); tick();
  await rt.compensate(wh.idempotency_key!, { agent: p3.agent, context: p3.context }); tick();
  await rt.run("data.purge_tenant", s(p3, 3), { agent: p3.agent, context: p3.context });
  const out = rt.evidence();
  rt.close();
  return out;
}
