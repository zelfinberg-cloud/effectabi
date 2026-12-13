import { appendFileSync, existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { LINT_RULES, lintAll, parseStrictJson, type LintReport } from "@effectabi/core";

export interface ActionInputs { paths: string[]; strict: boolean; failOnErrors: boolean; workspace: string }

export function readInputs(env: NodeJS.ProcessEnv = process.env): ActionInputs {
  const get = (n: string, d: string) => (env["INPUT_" + n.toUpperCase()] ?? d).trim() || d;
  return { paths: get("paths", ".").split(/[\n,]/).map((s) => s.trim()).filter(Boolean), strict: get("strict", "false") === "true", failOnErrors: get("fail-on-errors", "true") !== "false", workspace: env.GITHUB_WORKSPACE ?? process.cwd() };
}

function walk(p: string, out: string[]) {
  if (statSync(p).isFile()) { out.push(p); return; }
  for (const e of readdirSync(p).sort()) {
    if (e === "node_modules" || e.startsWith(".")) continue;
    const full = join(p, e);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (e.endsWith(".effect.json")) out.push(full);
  }
}

export function lintPaths(inputs: ActionInputs): { report: LintReport; files: string[]; sourceOf: Map<string, string> } {
  const files: string[] = [];
  for (const p of inputs.paths) { const abs = resolve(inputs.workspace, p); if (!existsSync(abs)) throw new Error("Path not found: " + p); walk(abs, files); }
  const sourceOf = new Map<string, string>();
  const docs = files.map((f) => {
    const source = relative(inputs.workspace, f) || f;
    let value: unknown;
    try { value = parseStrictJson(readFileSync(f), { maxBytes: 4 * 1024 * 1024 }); } catch (e) { value = { __parse_error: (e as Error).message }; }
    const id = (value as { id?: unknown })?.id;
    sourceOf.set(typeof id === "string" ? id : source, source);
    return { source, value };
  });
  return { report: lintAll(docs), files: files.map((f) => relative(inputs.workspace, f)), sourceOf };
}

const esc = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");

export function summaryMarkdown(report: LintReport, files: string[]): string {
  const head = "## " + (report.errors ? "❌" : "✅") + " EffectABI contract lint\n\n" + files.length + " contract file(s) · **" + report.errors + "** error(s) · **" + report.warnings + "** warning(s)\n\n";
  if (!report.findings.length) return head + "Every effect declares idempotency, reversibility, authorization, limits and evidence.\n";
  return head + "| Severity | Rule | Effect | Finding |\n|---|---|---|---|\n" + report.findings.map((f) => "| " + f.severity + " | " + f.rule + " | \`" + f.effect + "\` | " + esc(LINT_RULES[f.rule]!.title + ". " + f.message) + " |").join("\n") + "\n";
}

export function run(env: NodeJS.ProcessEnv = process.env, log: (s: string) => void = (s) => console.log(s)): { report: LintReport; failed: boolean } {
  const inputs = readInputs(env);
  const { report, files, sourceOf } = lintPaths(inputs);
  for (const f of report.findings) log("::" + (f.severity === "error" ? "error" : "warning") + " file=" + (sourceOf.get(f.effect) ?? "") + ",title=EffectABI " + f.rule + "::" + f.effect + ": " + LINT_RULES[f.rule]!.title + ". " + f.message.replace(/\n/g, " "));
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, summaryMarkdown(report, files));
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, "contracts=" + files.length + "\nerrors=" + report.errors + "\nwarnings=" + report.warnings + "\n");
  const failed = (inputs.failOnErrors && report.errors > 0) || (inputs.strict && report.warnings > 0);
  return { report, failed };
}
