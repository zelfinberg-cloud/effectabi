import type { Metadata } from "next";
import Link from "next/link";
import { verifyEvidenceChain } from "@effectabi/core";
import { AppShell } from "@/components/app-shell";
import { Card, DecisionBadge, Kpi, PageHeader, SignatureBadge, SimBanner, fmtDate } from "@/components/ui";
import { getRepository } from "@/server/context";

export const metadata: Metadata = { title: "Evidence log" };

const OUTCOME: Record<string, string> = { executed: "text-emerald-700", replayed: "text-sky-700", compensated: "text-sky-700", pending_approval: "text-amber-800", blocked: "text-red-700", failed: "text-red-700" };

export default async function EvidencePage() {
  const records = (await getRepository()).listEvidence();
  const v = verifyEvidenceChain(records);
  const n = (o: string) => records.filter((r) => r.outcome === o).length;
  return (
    <AppShell active="/evidence">
      <PageHeader eyebrow="Evidence" title="Evidence log" sub="One signed, hash-chained record per attempted execution, including blocked, replayed and compensated ones.">
        <div className="flex flex-wrap items-center gap-2">
          <SignatureBadge valid={v.valid} label={v.valid ? "Chain verified · " + v.count + " records" : "Chain invalid"} />
          <a href="/api/evidence" download="effectabi-evidence.json" className="rounded-[10px] border border-line bg-surface px-3.5 py-1.5 text-[13.5px] font-semibold hover:bg-paper">Download JSON</a>
          <Link href="/verify" className="rounded-[10px] bg-ink px-3.5 py-1.5 text-[13.5px] font-semibold text-white hover:bg-ink/90">Verify a chain</Link>
        </div>
      </PageHeader>
      <div className="space-y-6 px-5 py-6 md:px-10">
        <SimBanner>These records come from the reference runtime executing simulated Harbor &amp; Pine effects with a fixed clock. They are signed with the public demo key, which proves integrity, not identity.</SimBanner>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Kpi label="Executed" value={n("executed")} tone="good" testId="kpi-executed" />
          <Kpi label="Blocked" value={n("blocked")} tone="bad" testId="kpi-blocked" />
          <Kpi label="Waiting / replayed" value={n("pending_approval") + " / " + n("replayed")} tone="warn" />
          <Kpi label="Head SHA-256" value={<span className="mono text-[15px]">{v.head?.slice(0, 12) ?? "—"}…</span>} />
        </div>
        <Card title="Records" padded={false}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-[13px]">
              <thead className="border-b border-line bg-paper text-[12px] text-muted"><tr><th scope="col" className="px-5 py-2.5 font-medium">#</th><th scope="col" className="px-3 py-2.5 font-medium">Time</th><th scope="col" className="px-3 py-2.5 font-medium">Effect</th><th scope="col" className="px-3 py-2.5 font-medium">Agent</th><th scope="col" className="px-3 py-2.5 font-medium">Decision</th><th scope="col" className="px-3 py-2.5 font-medium">Outcome</th><th scope="col" className="px-3 py-2.5 font-medium">Evidence</th></tr></thead>
              <tbody className="divide-y divide-line">
                {records.map((r) => (
                  <tr key={r.seq} data-testid="evidence-row" className="align-top">
                    <td className="mono px-5 py-3 text-muted">{r.seq}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-sub">{fmtDate(r.at)}</td>
                    <td className="px-3 py-3"><Link href={"/registry/" + r.effect} className="mono font-medium text-ink hover:underline">{r.effect}</Link><p className="mono mt-0.5 text-[11px] text-muted">{r.reasons.join(" · ")}</p></td>
                    <td className="mono px-3 py-3 text-[12px] text-sub">{r.agent.replace("sample:", "")}</td>
                    <td className="px-3 py-3"><DecisionBadge decision={r.decision} />{r.approved_by && <p className="mt-1 text-[11.5px] text-muted">by {r.approved_by.replace("sample:", "")}</p>}</td>
                    <td className={"mono px-3 py-3 text-[12px] font-semibold " + (OUTCOME[r.outcome] ?? "")}>{r.outcome.replace("_", " ")}</td>
                    <td className="mono max-w-[300px] px-3 py-3 text-[11.5px] text-sub">{Object.entries(r.evidence).map(([k, val]) => <div key={k} className="truncate"><span className="text-muted">{k.split(".").pop()}</span> {typeof val === "string" && val.startsWith("sha256:") ? "sha256:" + val.slice(7, 15) + "…" : JSON.stringify(val)}</div>)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
