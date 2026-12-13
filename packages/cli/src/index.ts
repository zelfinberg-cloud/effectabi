#!/usr/bin/env node
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  CONTRACT_JSON_SCHEMA, DEFAULT_POLICY, EabiError, LINT_RULES, SAMPLE_CONTRACTS, SAMPLE_PLANS, DEMO_POLICY, buildSampleEvidence, evaluatePlan, lintAll,
  parseStrictJson, toMcpTools, validatePlan, validatePolicy, verifyEvidenceChain, type Policy
} from "@effectabi/core";

export const VERSION = "0.1.0";

const HELP = "effectabi " + VERSION + " - portable side-effect contracts for AI agents\n\n" +
  "Usage:\n" +
  "  effectabi init [--dir .]                       write sample contracts (effects/), policy and agent plans\n" +
  "  effectabi lint [paths...] [--strict] [--json]  validate *.effect.json contracts and flag dangerous ones\n" +
  "  effectabi plan <plan.json> [--contracts dir] [--policy file] [--fail-on deny|approve] [--json]\n" +
  "                                                 show allow / approve / deny for an agent's intended actions\n" +
  "  effectabi verify <evidence.json> [--trust keyid,...] [--json]\n" +
  "                                                 verify a signed, hash-chained evidence log\n" +
  "  effectabi export-mcp [paths...] [--out file]   emit MCP tool annotations derived from the contracts\n" +
  "  effectabi schema                               print the effectabi.contract.v1 JSON Schema\n" +
  "  effectabi sample-evidence [--out file]         write the simulated sample evidence chain\n\n" +
  "Defaults: contracts are read from ./effects (or the paths you pass); policy from ./effectabi.policy.json when present.\n";

export interface Io { out: (s: string) => void; err: (s: string) => void; cwd: string; color: boolean }
interface Args { _: string[]; flags: Record<string, string | boolean> }
const VALUED = new Set(["dir", "contracts", "policy", "fail-on", "trust", "out"]);

export function parseArgs(argv: string[]): Args {
  const out: Args = { _: [], flags: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a.startsWith("--")) {
      const eq = a.indexOf("=");
      const k = eq > 0 ? a.slice(2, eq) : a.slice(2);
      if (eq > 0) out.flags[k] = a.slice(eq + 1);
      else if (VALUED.has(k)) { const v = argv[++i]; if (v === undefined) throw new EabiError("USAGE", "--" + k + " needs a value."); out.flags[k] = v; }
      else out.flags[k] = true;
    } else if (a === "-h") out.flags.help = true;
    else out._.push(a);
  }
  return out;
}

const readJsonFile = (p: string) => parseStrictJson(readFileSync(p), { maxBytes: 16 * 1024 * 1024 });

/** Finds *.effect.json files (recursively, skipping node_modules and dot folders). */
export function findContracts(paths: string[]): string[] {
  const out: string[] = [];
  const walk = (p: string) => {
    const st = statSync(p);
    if (st.isFile()) { out.push(p); return; }
    for (const e of readdirSync(p).sort()) {
      if (e === "node_modules" || e.startsWith(".")) continue;
      const full = join(p, e);
      if (statSync(full).isDirectory()) walk(full);
      else if (e.endsWith(".effect.json")) out.push(full);
    }
  };
  for (const p of paths) { if (!existsSync(p)) throw new EabiError("NOT_FOUND", p + " does not exist."); walk(p); }
  return out;
}

export function loadContractDocs(paths: string[], cwd: string) {
  return findContracts(paths).map((f) => {
    let value: unknown;
    try { value = readJsonFile(f); } catch (e) { value = { __parse_error: (e as Error).message }; }
    return { source: relative(cwd, f) || f, value };
  });
}

function loadPolicy(io: Io, flag: string | boolean | undefined): Policy {
  const p = typeof flag === "string" ? resolve(io.cwd, flag) : join(io.cwd, "effectabi.policy.json");
  if (!existsSync(p)) { if (typeof flag === "string") throw new EabiError("NOT_FOUND", p + " does not exist."); return DEFAULT_POLICY; }
  const v = validatePolicy(readJsonFile(p));
  if (!v.valid) throw new EabiError("INVALID_POLICY", p + ": " + v.errors.map((e) => e.path + " " + e.message).join("; "));
  return v.policy;
}

export async function main(argv: string[], io: Io): Promise<number> {
  const paint = (code: string) => (s: string) => (io.color ? "\x1b[" + code + "m" + s + "\x1b[0m" : s);
  const bold = paint("1"), dim = paint("2"), red = paint("31"), green = paint("32"), yellow = paint("33");
  const tone = (d: string) => (d === "allow" ? green : d === "approve" ? yellow : red)(d.toUpperCase().padEnd(7));
  let args: Args;
  try { args = parseArgs(argv); } catch (e) { io.err((e as Error).message + "\n"); return 2; }
  const [cmd, ...rest] = args._;
  const f = args.flags;
  const defaultPaths = () => (rest.length ? rest.map((p) => resolve(io.cwd, p)) : [join(io.cwd, "effects")]);
  try {
    switch (cmd) {
      case undefined: case "help": io.out(HELP); return 0;
      case "version": case "--version": io.out(VERSION + "\n"); return 0;
      case "init": {
        const dir = resolve(io.cwd, typeof f.dir === "string" ? f.dir : ".");
        mkdirSync(join(dir, "effects"), { recursive: true });
        mkdirSync(join(dir, "plans"), { recursive: true });
        const written: string[] = [];
        const put = (p: string, v: unknown) => { if (existsSync(p) && !f.force) throw new EabiError("EXISTS", relative(io.cwd, p) + " exists (use --force)."); writeFileSync(p, JSON.stringify(v, null, 2) + "\n"); written.push(relative(io.cwd, p)); };
        for (const c of SAMPLE_CONTRACTS) put(join(dir, "effects", c.id + ".effect.json"), c);
        put(join(dir, "effectabi.policy.json"), DEMO_POLICY);
        for (const p of SAMPLE_PLANS) put(join(dir, "plans", p.id + ".plan.json"), p);
        io.out("Wrote " + written.length + " files (SAMPLE data for the fictional Harbor & Pine shop):\n" + written.map((w) => "  " + w).join("\n") + "\n" + dim("effects/data.purge_tenant.effect.json is deliberately unsafe; run: effectabi lint") + "\n");
        return 0;
      }
      case "lint": {
        const docs = loadContractDocs(defaultPaths(), io.cwd);
        const r = lintAll(docs);
        if (f.json) io.out(JSON.stringify({ files: docs.length, errors: r.errors, warnings: r.warnings, findings: r.findings }, null, 2) + "\n");
        else {
          for (const x of r.findings) io.out((x.severity === "error" ? red("error  ") : yellow("warning")) + " " + bold(x.rule) + " " + x.effect + dim(x.path ? " " + x.path : "") + "\n        " + LINT_RULES[x.rule]!.title + ". " + x.message + "\n");
          io.out((r.errors ? red("✖") : green("✔")) + " " + docs.length + " contract file(s), " + r.errors + " error(s), " + r.warnings + " warning(s)\n");
        }
        return r.errors || (f.strict && r.warnings) ? 1 : 0;
      }
      case "plan": {
        if (!rest[0]) throw new EabiError("USAGE", "effectabi plan <plan.json>");
        const pv = validatePlan(readJsonFile(resolve(io.cwd, rest[0])));
        if (!pv.valid) throw new EabiError("INVALID_PLAN", pv.errors.map((e) => e.path + " " + e.message).join("; "));
        const docs = loadContractDocs([typeof f.contracts === "string" ? resolve(io.cwd, f.contracts) : join(io.cwd, "effects")], io.cwd);
        const lr = lintAll(docs);
        const res = evaluatePlan(pv.plan, lr.contracts, loadPolicy(io, f.policy));
        if (f.json) io.out(JSON.stringify(res, null, 2) + "\n");
        else {
          io.out(bold(res.title) + dim("  agent " + res.agent) + "\n\n");
          for (const s of res.steps) {
            io.out("  " + String(s.index + 1).padStart(2) + ". " + tone(s.decision) + " " + bold(s.effect) + (s.note ? dim("  " + s.note) : "") + "\n");
            for (const r of s.reasons) io.out("        " + dim(r.code) + " " + r.message + "\n");
          }
          io.out("\n  " + green(res.summary.allow + " allow") + " · " + yellow(res.summary.approve + " need approval") + " · " + red(res.summary.deny + " denied") + "\n");
        }
        const fo = f["fail-on"];
        if (fo === "deny" && res.summary.deny) return 1;
        if (fo === "approve" && (res.summary.deny || res.summary.approve)) return 1;
        return 0;
      }
      case "verify": {
        if (!rest[0]) throw new EabiError("USAGE", "effectabi verify <evidence.json>");
        const trusted = typeof f.trust === "string" ? f.trust.split(",").map((s) => s.trim()).filter(Boolean) : undefined;
        const v = verifyEvidenceChain(readJsonFile(resolve(io.cwd, rest[0])), trusted ? { trustedKeyIds: trusted } : {});
        if (f.json) io.out(JSON.stringify(v, null, 2) + "\n");
        else {
          io.out((v.valid ? green("✔ VALID") : red("✖ INVALID")) + "  " + v.count + " record(s), signer key(s) " + (v.keys.join(", ") || "none") + "\n");
          if (v.head) io.out(dim("  head sha256 " + v.head) + "\n");
          for (const e of v.errors) io.out(red("  seq " + e.seq + ": ") + e.reason + "\n");
        }
        return v.valid ? 0 : 1;
      }
      case "export-mcp": {
        const r = lintAll(loadContractDocs(defaultPaths(), io.cwd));
        const doc = JSON.stringify(toMcpTools(r.contracts), null, 2) + "\n";
        if (typeof f.out === "string") { writeFileSync(resolve(io.cwd, f.out), doc); io.out("Wrote " + r.contracts.length + " MCP tool definitions to " + f.out + "\n"); }
        else io.out(doc);
        return 0;
      }
      case "schema": io.out(JSON.stringify(CONTRACT_JSON_SCHEMA, null, 2) + "\n"); return 0;
      case "sample-evidence": {
        const doc = JSON.stringify(await buildSampleEvidence(), null, 2) + "\n";
        if (typeof f.out === "string") { writeFileSync(resolve(io.cwd, f.out), doc); io.out("Wrote the simulated sample evidence chain to " + f.out + "\n"); }
        else io.out(doc);
        return 0;
      }
      default: io.err("Unknown command: " + cmd + "\n\n" + HELP); return 2;
    }
  } catch (e) {
    io.err(red("error") + " " + (e instanceof EabiError ? e.code + ": " : "") + (e as Error).message + "\n");
    return 2;
  }
}

const isMain = (() => { try { return import.meta.url === pathToFileURL(realpathSync(process.argv[1] ?? "")).href; } catch { return false; } })();
if (isMain) {
  main(process.argv.slice(2), { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s), cwd: process.cwd(), color: Boolean(process.stdout.isTTY && !process.env.NO_COLOR) }).then((c) => { process.exitCode = c; });
}
