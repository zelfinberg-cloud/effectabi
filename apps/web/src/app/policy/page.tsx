import type { Metadata } from "next";
import { DEMO_POLICY } from "@effectabi/core";
import { AppShell } from "@/components/app-shell";
import { PolicyForm } from "@/components/policy-form";
import { PageHeader } from "@/components/ui";
import { getRepository } from "@/server/context";
import { currentPolicy } from "@/server/services/registry";

export const metadata: Metadata = { title: "Policy" };

export default async function PolicyPage() {
  const policy = currentPolicy(await getRepository());
  return (
    <AppShell active="/policy">
      <PageHeader eyebrow="Policy" title="Decision policy" sub="Deny rules win over approval rules, which win over allow. Contracts set the caps; the policy sets how strict to be." />
      <div className="px-5 py-6 md:px-10">
        <PolicyForm initial={policy} sample={DEMO_POLICY} />
      </div>
    </AppShell>
  );
}
