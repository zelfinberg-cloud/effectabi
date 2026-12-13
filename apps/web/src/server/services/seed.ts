import { DEMO_POLICY, buildSampleEvidence, evidenceSha256 } from "@effectabi/core";
import type { Repository } from "../repository";

/** Seeds the simulated Harbor & Pine policy and the deterministic sample evidence chain (fictional data, public demo key). */
export async function seedDemo(repo: Repository): Promise<void> {
  if (!repo.getPolicy()) repo.savePolicy(DEMO_POLICY, "2026-12-13T15:00:00.000Z");
  if (repo.listEvidence().length) return;
  const chain = await buildSampleEvidence();
  repo.transaction(() => { for (const r of chain) repo.insertEvidence(r, evidenceSha256(r), "sample", r.at); });
}
