import type { Metadata } from "next";
import { SAMPLE_PLANS } from "@effectabi/core";
import { AppShell } from "@/components/app-shell";
import { Simulator } from "@/components/simulator";
import { PageHeader, SimBanner } from "@/components/ui";

export const metadata: Metadata = { title: "Decision simulator" };

export default function SimulatorPage() {
  return (
    <AppShell active="/simulator">
      <PageHeader eyebrow="Simulator" title="What would your agent be allowed to do?" sub="Pick an agent plan: every step is checked against its contract and the current policy. Nothing executes." />
      <div className="space-y-6 px-5 py-6 md:px-10">
        <SimBanner>Harbor &amp; Pine and its support, billing and ops agents are fictional. Plans are evaluated by the real EffectABI decision engine; no effect is executed.</SimBanner>
        <Simulator plans={SAMPLE_PLANS as unknown as ({ id: string; title: string } & Record<string, unknown>)[]} />
      </div>
    </AppShell>
  );
}
