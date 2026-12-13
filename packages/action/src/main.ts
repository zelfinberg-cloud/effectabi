import { run } from "./run.js";

try {
  const { report, failed } = run();
  console.log("EffectABI: " + report.contracts.length + " valid contract(s), " + report.errors + " error(s), " + report.warnings + " warning(s).");
  if (failed) {
    console.log("::error title=EffectABI::Unsafe or invalid side-effect contracts found.");
    process.exitCode = 1;
  }
} catch (e) {
  console.log("::error title=EffectABI::" + (e instanceof Error ? e.message : String(e)));
  process.exitCode = 1;
}
