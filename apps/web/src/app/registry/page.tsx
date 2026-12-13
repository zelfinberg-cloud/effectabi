import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Card, Kpi, LintBadge, PageHeader, RevBadge, SimBanner, Tag } from "@/components/ui";
import { listEntries } from "@/server/services/registry";

export const metadata: Metadata = { title: "Contract registry" };

export default function RegistryPage() {
  const entries = listEntries();
  const irreversible = entries.filter((e) => e.contract.reversibility.class === "irreversible").length;
  const flagged = entries.filter((e) => e.errors).length;
  return (
    <AppShell active="/registry">
      <PageHeader eyebrow="Registry" title="Effect contracts" sub="Every effectful operation your agents may call, with its declared risk.">
        <a href="/api/mcp" className="rounded-[10px] border border-line bg-surface px-4 py-2 text-[14px] font-semibold text-ink hover:bg-paper">Export as MCP tools</a>
      </PageHeader>
      <div className="space-y-6 px-5 py-6 md:px-10">
        <SimBanner />
        <div className="grid gap-4 sm:grid-cols-3">
          <Kpi label="Contracts" value={entries.length} testId="kpi-contracts" />
          <Kpi label="Irreversible" value={irreversible} tone="warn" hint="need caps or approval" />
          <Kpi label="Failing lint" value={flagged} tone={flagged ? "bad" : "good"} testId="kpi-flagged" hint="denied by policy" />
        </div>
        <Card title="Contracts" padded={false}>
          <ul className="divide-y divide-line">
            {entries.map(({ contract: c, errors, warnings }) => (
              <li key={c.id} data-testid="contract-row">
                <Link href={"/registry/" + c.id} className="flex flex-col gap-2 px-5 py-4 transition hover:bg-paper sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2"><span className="mono text-[13.5px] font-semibold text-ink">{c.id}</span><span className="text-[12px] text-muted">v{c.version}</span></p>
                    <p className="mt-0.5 truncate text-[13.5px] text-sub">{c.title}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Tag>{c.kind}</Tag>
                    <RevBadge value={c.reversibility.class} />
                    <Tag>approval: {c.authorization.approval}</Tag>
                    <Tag>{c.limits.blast_radius}</Tag>
                    <LintBadge errors={errors} warnings={warnings} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </AppShell>
  );
}
