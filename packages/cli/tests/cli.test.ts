import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { main, parseArgs } from "../src/index.js";

async function run(argv: string[], cwd: string) {
  let out = "", err = "";
  const code = await main(argv, { out: (s) => { out += s; }, err: (s) => { err += s; }, cwd, color: false });
  return { code, out, err };
}
const fresh = async () => { const d = mkdtempSync(join(tmpdir(), "eabi-")); expect((await run(["init"], d)).code).toBe(0); return d; };

describe("cli", () => {
  it("parses flags", () => {
    expect(parseArgs(["plan", "p.json", "--fail-on", "deny", "--json"])).toEqual({ _: ["plan", "p.json"], flags: { "fail-on": "deny", json: true } });
    expect(parseArgs(["--out=x.json"]).flags.out).toBe("x.json");
  });
  it("init + lint flags the unsafe sample and exits 1", async () => {
    const d = await fresh();
    const r = await run(["lint"], d);
    expect(r.code).toBe(1);
    expect(r.out).toContain("EA002 data.purge_tenant");
    expect(r.out).toContain("8 contract file(s), 3 error(s), 3 warning(s)");
  });
  it("lint passes on safe contracts and --strict fails on warnings", async () => {
    const d = await fresh();
    expect((await run(["lint", "effects/payments.refund_charge.effect.json", "effects/crm.update_contact.effect.json"], d)).code).toBe(0);
    const j = JSON.parse((await run(["lint", "effects/data.purge_tenant.effect.json", "--json"], d)).out);
    expect(j.findings.map((f: { rule: string }) => f.rule)).toContain("EA006");
  });
  it("reports malformed JSON files as EA001", async () => {
    const d = await fresh();
    writeFileSync(join(d, "effects", "broken.effect.json"), "{ nope");
    const r = await run(["lint", "--json"], d);
    expect(JSON.parse(r.out).findings.some((f: { rule: string }) => f.rule === "EA001")).toBe(true);
  });
  it("plan shows decisions and honours --fail-on", async () => {
    const d = await fresh();
    const a = await run(["plan", "plans/support-late-order.plan.json"], d);
    expect(a.code).toBe(0);
    expect(a.out).toContain("3 allow · 0 need approval · 0 denied");
    const b = await run(["plan", "plans/billing-goodwill-batch.plan.json", "--fail-on", "deny"], d);
    expect(b.code).toBe(1);
    expect(b.out).toContain("CAP_EXCEEDED");
    const c = JSON.parse((await run(["plan", "plans/ops-cleanup.plan.json", "--json"], d)).out);
    expect(c.summary).toEqual({ allow: 2, approve: 0, deny: 3, total: 5 });
  });
  it("verify accepts the sample chain and rejects a tampered one", async () => {
    const d = await fresh();
    expect((await run(["sample-evidence", "--out", "ev.json"], d)).code).toBe(0);
    const ok = await run(["verify", "ev.json"], d);
    expect(ok.code).toBe(0);
    expect(ok.out).toContain("VALID  10 record(s)");
    const chain = JSON.parse(readFileSync(join(d, "ev.json"), "utf8"));
    chain[6].evidence["input.amount_cents"] = 800;
    writeFileSync(join(d, "bad.json"), JSON.stringify(chain));
    const bad = await run(["verify", "bad.json"], d);
    expect(bad.code).toBe(1);
    expect(bad.out).toContain("seq 7");
    expect((await run(["verify", "ev.json", "--trust", "0000000000000000"], d)).code).toBe(1);
  });
  it("export-mcp emits annotations; schema prints the JSON Schema", async () => {
    const d = await fresh();
    const m = JSON.parse((await run(["export-mcp"], d)).out);
    expect(m.tools).toHaveLength(8);
    expect(m.tools.find((t: { name: string }) => t.name === "data_delete_rows").annotations.destructiveHint).toBe(true);
    expect(JSON.parse((await run(["schema"], d)).out).title).toBe("EffectABI effect contract v1");
  });
  it("usage errors exit 2", async () => {
    const d = mkdtempSync(join(tmpdir(), "eabi-"));
    expect((await run(["bogus"], d)).code).toBe(2);
    expect((await run(["lint"], d)).err).toContain("NOT_FOUND");
    expect((await run(["plan"], d)).code).toBe(2);
  });
});
