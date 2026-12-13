import { createHmac } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DEMO_POLICY, SAMPLE_PLANS } from "@effectabi/core";
import { resetRepository } from "@/server/context";
import { resetRateLimits } from "@/server/security/http";
import { verifyPaddleSignature } from "@/server/services/billing";
import * as health from "@/app/api/health/route";
import * as policy from "@/app/api/policy/route";
import * as plan from "@/app/api/plan/route";
import * as evidence from "@/app/api/evidence/route";
import * as verify from "@/app/api/verify/route";
import * as mcp from "@/app/api/mcp/route";
import * as checkout from "@/app/api/billing/checkout/route";
import * as paddle from "@/app/api/webhooks/paddle/route";

const H = { "content-type": "application/json", origin: "http://localhost:3500", host: "localhost:3500", "sec-fetch-site": "same-origin" };
const req = (method: string, body?: unknown, headers: Record<string, string> = H) => new Request("http://localhost:3500/api", { method, headers, ...(body !== undefined ? { body: typeof body === "string" ? body : JSON.stringify(body) } : {}) });

beforeAll(() => {
  process.env.DATABASE_URL = "file:" + join(mkdtempSync(join(tmpdir(), "eabi-web-")), "t.db");
  process.env.EFFECTABI_MIGRATIONS_DIR = join(process.cwd(), "migrations", "sqlite");
  delete process.env.PADDLE_API_KEY;
  delete process.env.PADDLE_WEBHOOK_SECRET;
  resetRepository();
});
beforeEach(() => resetRateLimits());

describe("api", () => {
  it("health reports the seeded sample registry and evidence", async () => {
    expect(await (await health.GET()).json()).toMatchObject({ status: "ok", contracts: 8, evidence: 10 });
  });
  it("plan evaluates sample plans and validates input", async () => {
    const r = await plan.POST(req("POST", SAMPLE_PLANS[1]));
    expect((await r.json()).result.summary).toEqual({ allow: 0, approve: 2, deny: 2, total: 4 });
    const bad = await plan.POST(req("POST", { schema: "effectabi.plan.v1" }));
    expect(bad.status).toBe(422);
    expect((await plan.POST(req("POST", "{bad"))).status).toBe(400);
    expect((await plan.POST(req("POST", SAMPLE_PLANS[0], { "content-type": "text/plain" }))).status).toBe(415);
  });
  it("policy PUT validates, persists, changes decisions and enforces same-origin", async () => {
    expect((await policy.PUT(req("PUT", { ...DEMO_POLICY, irreversible: "maybe" }))).status).toBe(422);
    expect((await policy.PUT(req("PUT", DEMO_POLICY, { ...H, origin: "https://evil.example", "sec-fetch-site": "cross-site" }))).status).toBe(403);
    expect((await policy.PUT(req("PUT", { ...DEMO_POLICY, name: "strict", irreversible: "always" }))).status).toBe(200);
    expect((await (await policy.GET()).json()).policy.name).toBe("strict");
    const r = await (await plan.POST(req("POST", SAMPLE_PLANS[0]))).json();
    expect(r.result.summary).toMatchObject({ allow: 1, approve: 2 });
    await policy.PUT(req("PUT", DEMO_POLICY));
  });
  it("requires a bearer token for policy writes when EFFECTABI_ADMIN_TOKEN is set", async () => {
    process.env.EFFECTABI_ADMIN_TOKEN = "s3cret";
    try {
      expect((await policy.PUT(req("PUT", DEMO_POLICY))).status).toBe(401);
      expect((await policy.PUT(req("PUT", DEMO_POLICY, { ...H, authorization: "Bearer s3cret" }))).status).toBe(200);
    } finally { delete process.env.EFFECTABI_ADMIN_TOKEN; }
  });
  it("evidence verifies, and tampering is detected by /api/verify", async () => {
    const chain = await (await evidence.GET()).json();
    expect((await (await verify.POST(req("POST", chain))).json()).valid).toBe(true);
    chain[9].outcome = "executed";
    const v = await (await verify.POST(req("POST", chain))).json();
    expect(v.valid).toBe(false);
    expect(v.errors[0].seq).toBe(10);
    expect((await verify.POST(req("POST", { not: "array" }))).status).toBe(422);
  });
  it("mcp export lists annotated tools", async () => {
    const j = await (await mcp.GET()).json();
    expect(j.tools).toHaveLength(8);
    expect(j.tools[0].annotations).toHaveProperty("destructiveHint");
  });
  it("billing checkout returns 503 until Paddle is configured; webhook 503 without secret", async () => {
    const r = await checkout.POST(req("POST", { plan: "team" }));
    expect(r.status).toBe(503);
    expect((await r.json()).error.code).toBe("BILLING_NOT_CONFIGURED");
    expect((await checkout.POST(req("POST", { plan: "gold" }))).status).toBe(422);
    expect((await paddle.POST(req("POST", "{}"))).status).toBe(503);
  });
  it("paddle webhook verifies HMAC, is idempotent and ignores stale events", async () => {
    process.env.PADDLE_WEBHOOK_SECRET = "whsec_test";
    process.env.PADDLE_PRICE_TEAM = "pri_team";
    try {
      const send = (ev: unknown, sig?: string) => {
        const raw = JSON.stringify(ev), ts = Math.floor(Date.now() / 1000);
        const h1 = createHmac("sha256", "whsec_test").update(ts + ":" + raw).digest("hex");
        return paddle.POST(new Request("http://localhost/api/webhooks/paddle", { method: "POST", headers: { "paddle-signature": sig ?? "ts=" + ts + ";h1=" + h1 }, body: raw }));
      };
      const ev = { event_id: "evt_1", event_type: "subscription.created", occurred_at: "2026-12-13T10:00:00Z", data: { id: "sub_1", status: "active", customer_id: "ctm_1", items: [{ price: { id: "pri_team" } }] } };
      expect((await send(ev, "ts=1;h1=00")).status).toBe(401);
      expect(await (await send(ev)).json()).toMatchObject({ duplicate: false, status: "processed" });
      expect(await (await send(ev)).json()).toMatchObject({ duplicate: true });
      expect(await (await send({ ...ev, event_id: "evt_0", occurred_at: "2026-12-12T10:00:00Z" })).json()).toMatchObject({ status: "stale" });
      expect(verifyPaddleSignature("x", "ts=abc;h1=00", "s")).toBe(false);
    } finally { delete process.env.PADDLE_WEBHOOK_SECRET; delete process.env.PADDLE_PRICE_TEAM; }
  });
});
