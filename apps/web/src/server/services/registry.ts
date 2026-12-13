import { DEFAULT_POLICY, SAMPLE_CONTRACTS, contractSha256, lintAll, type EffectContract, type LintFinding, type Policy } from "@effectabi/core";
import type { Repository } from "../repository";

const report = lintAll(SAMPLE_CONTRACTS.map((c) => ({ source: c.id, value: c })));

export interface RegistryEntry { contract: EffectContract; sha256: string; findings: LintFinding[]; errors: number; warnings: number }

/** The registry served by this self-hosted instance: the sample contracts, linted once at startup. */
export function listEntries(): RegistryEntry[] {
  return report.contracts.map((c) => {
    const findings = report.findings.filter((f) => f.effect === c.id);
    return { contract: c, sha256: contractSha256(c), findings, errors: findings.filter((f) => f.severity === "error").length, warnings: findings.filter((f) => f.severity === "warning").length };
  });
}

export const getEntry = (id: string) => listEntries().find((e) => e.contract.id === id) ?? null;
export const contracts = () => report.contracts;
export const currentPolicy = (repo: Repository): Policy => repo.getPolicy() ?? DEFAULT_POLICY;
