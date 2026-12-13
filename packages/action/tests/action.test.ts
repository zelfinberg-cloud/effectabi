import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SAMPLE_CONTRACTS } from "@effectabi/core";
import { readInputs, run, summaryMarkdown } from "../src/run.js";

function repo(ids: string[]) {
  const d = mkdtempSync(join(tmpdir(), "eabi-action-"));
  for (const c of SAMPLE_CONTRACTS.filter((x) => ids.includes(x.id))) writeFileSync(join(d, c.id + ".effect.json"), JSON.stringify(c));
  return d;
}
const env = (d: string, extra: Record<string, string> = {}) => {
  const summary = join(d, "summary.md"), output = join(d, "out.txt");
  writeFileSync(summary, ""); writeFileSync(output, "");
  return { e: { GITHUB_WORKSPACE: d, GITHUB_STEP_SUMMARY: summary, GITHUB_OUTPUT: output, INPUT_PATHS: ".", ...extra }, summary, output };
};

describe("action", () => {
  it("reads inputs with defaults", () => {
    expect(readInputs({ INPUT_PATHS: "effects, more\nother" })).toMatchObject({ paths: ["effects", "more", "other"], strict: false, failOnErrors: true });
  });
  it("passes a repo of safe contracts and writes a summary + outputs", () => {
    const d = repo(["payments.refund_charge", "crm.update_contact"]);
    const { e, summary, output } = env(d);
    const logs: string[] = [];
    const r = run(e, (s) => logs.push(s));
    expect(r.failed).toBe(false);
    expect(readFileSync(summary, "utf8")).toContain("✅ EffectABI contract lint");
    expect(readFileSync(output, "utf8")).toContain("errors=0");
    expect(logs).toEqual([]);
  });
  it("fails a PR that adds an unsafe effect, with file annotations", () => {
    const d = repo(["payments.refund_charge", "data.purge_tenant"]);
    const { e, summary } = env(d);
    const logs: string[] = [];
    const r = run(e, (s) => logs.push(s));
    expect(r.failed).toBe(true);
    expect(logs.some((l) => l.startsWith("::error file=data.purge_tenant.effect.json,title=EffectABI EA002::"))).toBe(true);
    expect(readFileSync(summary, "utf8")).toContain("| error | EA006 | \`data.purge_tenant\`");
    expect(run({ ...e, "INPUT_FAIL-ON-ERRORS": "false" }, () => {}).failed).toBe(false);
  });
  it("strict mode fails on warnings", () => {
    const d = repo(["payments.refund_charge"]);
    const c = { ...SAMPLE_CONTRACTS[1]!, id: "payments.void", limits: { ...SAMPLE_CONTRACTS[1]!.limits, max_per_minute: undefined } };
    writeFileSync(join(d, "void.effect.json"), JSON.stringify(c));
    const { e } = env(d, { INPUT_STRICT: "true" });
    expect(run(e, () => {}).failed).toBe(true);
  });
  it("summary escapes table pipes", () => {
    expect(summaryMarkdown({ findings: [{ rule: "EA005", severity: "error", effect: "a.b", message: "x|y" }], errors: 1, warnings: 0, contracts: [] }, ["a"])).toContain("x\\|y");
  });
});
