import { describe, expect, it } from "vitest";
import {
  CONTRACT_JSON_SCHEMA, DEFAULT_POLICY, DEMO_KEY, DEMO_POLICY, SAMPLE_CONTRACTS, SAMPLE_PLANS, buildSampleEvidence, createRuntime, decide, defineEffect,
  evaluatePlan, generateKeyPair, globMatch, keyIdFor, lintAll, lintContract, renderTemplate, toMcpTools, validateContract, validatePlan, validatePolicy,
  verifyEvidenceChain, type EffectContract, type EvidenceRecord, type Policy
} from "../src/index.js";

const C = (id: string) => structuredClone(SAMPLE_CONTRACTS.find((c) => c.id === id)!);
const refund = () => C("payments.refund_charge");
const agent = { id: "test-agent", scopes: ["payments:refund", "email:send", "crm:write", "webhooks:write", "data:delete"] };
const ctx = { order: { status: "late" } };

describe("schema", () => {
  it("accepts every sample contract, policy and plan", () => {
    for (const c of SAMPLE_CONTRACTS) expect(validateContract(c).valid, c.id).toBe(true);
    expect(validatePolicy(DEMO_POLICY).valid).toBe(true);
    for (const p of SAMPLE_PLANS) expect(validatePlan(p).valid).toBe(true);
  });
  it("reports precise paths for invalid contracts", () => {
    const bad = { ...refund(), id: "Refund", extra: 1, limits: { blast_radius: "planet", caps: [] } } as unknown;
    const v = validateContract(bad);
    expect(v.valid).toBe(false);
    if (!v.valid) expect(v.errors.map((e) => e.path)).toEqual(expect.arrayContaining(["/id", "/extra", "/limits/blast_radius"]));
    expect(validateContract(null).valid).toBe(false);
  });
  it("JSON Schema and validator agree on required fields", () => {
    const required = [...CONTRACT_JSON_SCHEMA.required];
    for (const k of required) {
      const c = refund() as unknown as Record<string, unknown>;
      delete c[k];
      const v = validateContract(c);
      expect(v.valid, k).toBe(false);
    }
    expect(Object.keys(CONTRACT_JSON_SCHEMA.properties).sort()).toEqual([...required, "input_schema"].sort());
  });
  it("rejects bad policies", () => {
    expect(validatePolicy({ ...DEMO_POLICY, irreversible: "sometimes" }).valid).toBe(false);
    expect(validatePolicy({ ...DEMO_POLICY, deny_kinds: ["laser"] }).valid).toBe(false);
  });
});

describe("lint", () => {
  it("passes the safe samples and flags the unsafe one", () => {
    const r = lintAll(SAMPLE_CONTRACTS.map((c) => ({ source: c.id, value: c })));
    expect(new Set(r.findings.map((f) => f.effect))).toEqual(new Set(["data.purge_tenant"]));
    expect(r.findings.filter((f) => f.severity === "error").map((f) => f.rule).sort()).toEqual(["EA002", "EA005", "EA006"]);
  });
  it("catches missing compensation, key template, duplicates and dangling compensation", () => {
    const a = { ...C("api.create_webhook"), reversibility: { class: "compensatable" as const } };
    expect(lintContract(a).map((f) => f.rule)).toContain("EA003");
    const b = { ...refund(), idempotency: { strategy: "key" as const } };
    expect(lintContract(b).map((f) => f.rule)).toContain("EA004");
    const r = lintAll([{ source: "a", value: refund() }, { source: "b", value: refund() }, { source: "c", value: C("api.create_webhook") }]);
    expect(r.findings.map((f) => f.rule)).toEqual(expect.arrayContaining(["EA007", "EA008"]));
  });
  it("turns schema errors into EA001", () => {
    const r = lintAll([{ source: "x.effect.json", value: { schema: "effectabi.contract.v1", id: "x.y" } }]);
    expect(r.errors).toBeGreaterThan(0);
    expect(r.findings.every((f) => f.rule === "EA001")).toBe(true);
  });
});

describe("decide", () => {
  it("allows a bounded refund under the threshold", () => {
    const d = decide(refund(), { effect: "payments.refund_charge", input: { charge_id: "c", amount_cents: 100, reason: "x" } }, agent, DEMO_POLICY, { context: ctx });
    expect(d.decision).toBe("allow");
    expect(d.contract_sha256).toMatch(/^[0-9a-f]{64}$/);
  });
  it("requires approval above the threshold and denies above the cap", () => {
    const req = (n: number) => ({ effect: "payments.refund_charge", input: { charge_id: "c", amount_cents: n, reason: "x" } });
    expect(decide(refund(), req(5001), agent, DEMO_POLICY, { context: ctx }).decision).toBe("approve");
    expect(decide(refund(), req(50001), agent, DEMO_POLICY, { context: ctx }).decision).toBe("deny");
  });
  it("denies on failed preconditions, missing scopes, rate limits and unknown effects", () => {
    const req = { effect: "payments.refund_charge", input: { charge_id: "c", amount_cents: 10, reason: "x" } };
    expect(decide(refund(), req, agent, DEMO_POLICY, { context: { order: { status: "pending" } } }).reasons[0]!.code).toBe("PRECONDITION_FAILED");
    expect(decide(refund(), req, { id: "a", scopes: [] }, DEMO_POLICY, { context: ctx }).reasons.map((r) => r.code)).toContain("MISSING_SCOPE");
    expect(decide(refund(), req, agent, DEMO_POLICY, { context: ctx, recentCount: 10 }).reasons.map((r) => r.code)).toContain("RATE_LIMITED");
    expect(decide(undefined, req, agent, DEMO_POLICY).decision).toBe("deny");
    expect(decide(refund(), { ...req, input: { charge_id: "c" } }, agent, DEMO_POLICY, { context: ctx }).reasons.map((r) => r.code)).toContain("CAP_FIELD_MISSING");
  });
  it("applies policy knobs", () => {
    const req = { effect: "payments.refund_charge", input: { charge_id: "c", amount_cents: 10, reason: "x" } };
    const strict: Policy = { ...DEFAULT_POLICY, irreversible: "always" };
    expect(decide(refund(), req, agent, strict, { context: ctx }).decision).toBe("approve");
    expect(decide(refund(), req, agent, { ...DEFAULT_POLICY, deny_kinds: ["payment"] }, { context: ctx }).decision).toBe("deny");
    expect(decide(refund(), req, agent, { ...DEFAULT_POLICY, deny_effects: ["payments.*"] }, { context: ctx }).decision).toBe("deny");
    expect(decide(refund(), req, agent, { ...DEFAULT_POLICY, approval_kinds: ["payment"] }, { context: ctx }).decision).toBe("approve");
    const noIdem: EffectContract = { ...C("crm.update_contact"), idempotency: { strategy: "none" }, replay: { safe: false } };
    expect(decide(noIdem, { effect: noIdem.id, input: { contact_id: "x", fields: {} } }, agent, DEFAULT_POLICY).reasons.map((r) => r.code)).toContain("NOT_REPLAY_SAFE");
  });
});

describe("plan", () => {
  it("evaluates the sample plans deterministically", () => {
    const s = SAMPLE_PLANS.map((p) => evaluatePlan(p, SAMPLE_CONTRACTS, DEMO_POLICY).summary);
    expect(s).toEqual([{ allow: 3, approve: 0, deny: 0, total: 3 }, { allow: 0, approve: 2, deny: 2, total: 4 }, { allow: 2, approve: 0, deny: 3, total: 5 }]);
  });
  it("counts repeated calls against max_per_minute", () => {
    const p = { ...SAMPLE_PLANS[0]!, steps: Array.from({ length: 12 }, (_, i) => ({ effect: "payments.refund_charge", input: { charge_id: "c" + i, amount_cents: 100, reason: "x" } })) };
    const r = evaluatePlan(p, SAMPLE_CONTRACTS, DEMO_POLICY);
    expect(r.summary).toMatchObject({ allow: 10, deny: 2 });
  });
});

describe("runtime", () => {
  const make = (policy = DEMO_POLICY) => {
    let t = Date.parse("2026-01-01T00:00:00Z");
    const rt = createRuntime({ policy, signingKey: DEMO_KEY.privateKey, now: () => new Date(t) });
    return { rt, advance: (ms: number) => { t += ms; } };
  };
  it("executes once per idempotency key and replays the stored result", async () => {
    const { rt } = make();
    let calls = 0;
    const run = rt.define(refund(), () => ({ refund_id: "re_" + ++calls }));
    const input = { charge_id: "ch_1", amount_cents: 1000, reason: "late" };
    const a = await run(input, { agent, context: ctx });
    const b = await run(input, { agent, context: ctx });
    expect([a.status, b.status, calls]).toEqual(["executed", "replayed", 1]);
    expect(b.result).toEqual({ refund_id: "re_1" });
    expect(a.idempotency_key).toBe("payments.refund_charge:ch_1:1000");
    expect(rt.verify().valid).toBe(true);
  });
  it("holds for approval and records who approved", async () => {
    const { rt } = make();
    const run = rt.define(refund(), () => ({ refund_id: "re_x" }));
    const input = { charge_id: "ch_2", amount_cents: 9000, reason: "goodwill" };
    expect((await run(input, { agent, context: ctx })).status).toBe("needs_approval");
    const ok = await run(input, { agent, context: ctx, approvedBy: "alice" });
    expect(ok.status).toBe("executed");
    expect(ok.evidence.approved_by).toBe("alice");
  });
  it("denies, records evidence, and never calls the implementation", async () => {
    const { rt } = make();
    let called = false;
    const run = rt.define(refund(), () => { called = true; return null; });
    const r = await run({ charge_id: "c", amount_cents: 999999, reason: "x" }, { agent, context: ctx });
    expect(r.status).toBe("denied");
    expect(called).toBe(false);
    expect(r.evidence.outcome).toBe("blocked");
    expect((await rt.run("nope.nothing", {}, { agent })).status).toBe("denied");
  });
  it("releases the key when the implementation throws so a retry can run", async () => {
    const { rt } = make();
    let n = 0;
    const run = rt.define(refund(), () => { if (++n === 1) throw new Error("processor timeout"); return { refund_id: "re_ok" }; });
    const input = { charge_id: "ch_3", amount_cents: 10, reason: "x" };
    const a = await run(input, { agent, context: ctx });
    expect(a.status).toBe("failed");
    expect(a.evidence.error).toBe("processor timeout");
    expect((await run(input, { agent, context: ctx })).status).toBe("executed");
  });
  it("enforces max_per_minute over a sliding window and expires keys after ttl", async () => {
    const { rt, advance } = make();
    const run = rt.define(refund(), () => ({ ok: true }));
    for (let i = 0; i < 10; i++) expect((await run({ charge_id: "c" + i, amount_cents: 10, reason: "x" }, { agent, context: ctx })).status).toBe("executed");
    expect((await run({ charge_id: "c10", amount_cents: 10, reason: "x" }, { agent, context: ctx })).decision.reasons.map((r) => r.code)).toContain("RATE_LIMITED");
    advance(86_401_000);
    expect((await run({ charge_id: "c0", amount_cents: 10, reason: "x" }, { agent, context: ctx })).status).toBe("executed");
  });
  it("runs registered compensation once and refuses irreversible effects", async () => {
    const { rt } = make();
    const undone: string[] = [];
    const hook = rt.define(C("api.create_webhook"), (i) => ({ webhook_id: "wh_" + String(i.url).length }), { compensate: (_i, r) => { undone.push(String((r as { webhook_id: string }).webhook_id)); } });
    const r = await hook({ url: "https://x.example", events: [] }, { agent });
    const ev = await rt.compensate(r.idempotency_key!, { agent });
    expect(ev.outcome).toBe("compensated");
    expect(ev.compensation).toBe("api.delete_webhook");
    expect(undone).toEqual(["wh_17"]);
    await expect(rt.compensate(r.idempotency_key!, { agent })).rejects.toThrow(/already compensated/);
    const pay = rt.define(refund(), () => ({ ok: 1 }), { compensate: () => undefined });
    const p = await pay({ charge_id: "c", amount_cents: 10, reason: "x" }, { agent, context: ctx });
    await expect(rt.compensate(p.idempotency_key!, { agent })).rejects.toThrow(/irreversible/);
  });
  it("redacts declared fields in evidence", async () => {
    const { rt } = make();
    const send = rt.define(C("messaging.send_email"), () => ({ message_id: "m1" }));
    const r = await send({ message_id: "x", template: "order_update", to: ["a@b.example"], recipient_count: 1 }, { agent });
    expect(String(r.evidence.evidence["input.to"])).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(r.evidence.evidence["result.message_id"]).toBe("m1");
  });
  it("rejects invalid contracts and duplicate registration", () => {
    expect(() => defineEffect({ ...refund(), version: "one" }, () => null)).toThrow(/INVALID|version/);
    const { rt } = make();
    rt.define(refund(), () => null);
    expect(() => rt.define(refund(), () => null)).toThrow(/already registered/);
  });
});

describe("evidence chain", () => {
  it("sample chain is deterministic and valid", async () => {
    const a = await buildSampleEvidence();
    const b = await buildSampleEvidence();
    expect(a).toEqual(b);
    expect(a.map((r) => r.outcome)).toEqual(["executed", "executed", "executed", "replayed", "pending_approval", "executed", "blocked", "executed", "compensated", "blocked"]);
    const v = verifyEvidenceChain(a, { trustedKeyIds: [keyIdFor(DEMO_KEY.publicKey)] });
    expect(v).toMatchObject({ valid: true, count: 10 });
  });
  it("detects edits, deletions, reordering and untrusted keys", async () => {
    const chain = await buildSampleEvidence();
    const edited = structuredClone(chain) as EvidenceRecord[];
    edited[6]!.decision = "allow";
    expect(verifyEvidenceChain(edited).errors[0]).toMatchObject({ seq: 7, reason: expect.stringMatching(/Signature/) });
    const removed = chain.filter((r) => r.seq !== 5);
    expect(verifyEvidenceChain(removed).valid).toBe(false);
    const swapped = [chain[1], chain[0], ...chain.slice(2)];
    expect(verifyEvidenceChain(swapped).valid).toBe(false);
    expect(verifyEvidenceChain(chain, { trustedKeyIds: [keyIdFor(generateKeyPair().publicKey)] }).valid).toBe(false);
    expect(() => verifyEvidenceChain({})).toThrow(/array/);
    expect(verifyEvidenceChain([{ schema: "nope" }]).valid).toBe(false);
  });
});

describe("mcp export and utils", () => {
  it("emits annotations reflecting the contract", () => {
    const { tools } = toMcpTools(SAMPLE_CONTRACTS);
    const t = tools.find((x) => x.name === "payments_refund_charge")!;
    expect(t.annotations).toEqual({ title: "Refund a card charge", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true });
    expect(t.description).toContain("IRREVERSIBLE");
    expect(t.description).toContain("Refund amount auto-runs up to 5000");
    const crm = tools.find((x) => x.name === "crm_update_contact")!;
    expect(crm.annotations.destructiveHint).toBe(false);
    expect(tools.map((x) => x.name)).toEqual([...tools.map((x) => x.name)].sort());
  });
  it("globs and templates", () => {
    expect(globMatch("data.purge_*", "data.purge_tenant")).toBe(true);
    expect(globMatch("data.purge_*", "data.delete_rows")).toBe(false);
    expect(renderTemplate("{input.a}:{input.b}", { input: { a: 1, b: "x" } })).toBe("1:x");
    expect(renderTemplate("{input.a}", { input: {} })).toBeNull();
  });
});
