import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LINT_RULES, toMcpTools } from "@effectabi/core";
import { AppShell } from "@/components/app-shell";
import { Card, LintBadge, PageHeader, RevBadge, SimBanner, Tag } from "@/components/ui";
import { getEntry } from "@/server/services/registry";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return { title: decodeURIComponent(id) };
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return <><dt className="text-[13px] text-muted">{k}</dt><dd className="min-w-0 text-[13.5px] text-ink">{children}</dd></>;
}

export default async function ContractPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const e = getEntry(decodeURIComponent(id));
  if (!e) notFound();
  const c = e.contract;
  const tool = toMcpTools([c]).tools[0]!;
  return (
    <AppShell active="/registry">
      <PageHeader eyebrow={"Contract · v" + c.version} title={<span className="mono">{c.id}</span>} sub={c.title}>
        <div className="flex flex-wrap items-center gap-2"><RevBadge value={c.reversibility.class} /><LintBadge errors={e.errors} warnings={e.warnings} /></div>
      </PageHeader>
      <div className="space-y-6 px-5 py-6 md:px-10">
        <SimBanner />
        <p className="max-w-3xl text-[14.5px] leading-relaxed text-sub">{c.description}</p>
        <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
          <Card title="Declared behaviour" testId="contract-detail">
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[150px_1fr]">
              <Row k="Target"><span className="mono text-[12.5px]">{c.target.system}</span> · <span className="mono text-[12.5px]">{c.target.operation}</span></Row>
              <Row k="Kind"><Tag>{c.kind}</Tag></Row>
              <Row k="Idempotency">{c.idempotency.strategy === "key" ? <>key <span className="mono text-[12.5px]">{c.idempotency.key_template}</span>{c.idempotency.ttl_seconds ? " · ttl " + c.idempotency.ttl_seconds + "s" : ""}</> : c.idempotency.strategy}</Row>
              <Row k="Reversibility">{c.reversibility.class}{c.reversibility.compensation && <> · undo with <Link className="mono text-[12.5px] text-link hover:underline" href={"/registry/" + c.reversibility.compensation}>{c.reversibility.compensation}</Link></>}</Row>
              <Row k="Authorization"><span className="flex flex-wrap items-center gap-1.5">{c.authorization.scopes.length ? c.authorization.scopes.map((s) => <Tag key={s}>{s}</Tag>) : <span className="text-red-700">no scopes</span>}<span className="ml-1">approval <strong>{c.authorization.approval}</strong></span></span></Row>
              <Row k="Replay">{c.replay.safe ? "replay-safe" : "not replay-safe"}{c.replay.notes ? " · " + c.replay.notes : ""}</Row>
              <Row k="Blast radius">{c.limits.blast_radius}{c.limits.max_per_minute ? " · max " + c.limits.max_per_minute + "/min" : " · no rate limit"}</Row>
              <Row k="Caps">{c.limits.caps.length ? <ul className="space-y-1">{c.limits.caps.map((cap) => <li key={cap.path}><span className="font-medium">{cap.label}</span> <span className="mono text-[12px] text-muted">{cap.path}</span>: {cap.approve_above !== undefined ? <>auto-run ≤ <strong>{cap.approve_above}</strong>, </> : null}hard max <strong>{cap.max}</strong> {cap.unit}</li>)}</ul> : "none"}</Row>
              <Row k="Preconditions">{c.preconditions.length ? <ul className="space-y-1">{c.preconditions.map((p) => <li key={p.id}>{p.description} <span className="mono text-[12px] text-muted">{p.path} {p.op} {p.value !== undefined ? JSON.stringify(p.value) : ""}</span></li>)}</ul> : "none"}</Row>
              <Row k="Evidence"><span className="flex flex-wrap gap-1.5">{c.evidence.fields.length ? c.evidence.fields.map((f) => <Tag key={f}>{f}{c.evidence.redact?.includes(f) ? " (hashed)" : ""}</Tag>) : <span className="text-amber-800">hashes only</span>}</span></Row>
              <Row k="SHA-256"><span className="mono break-all text-[11.5px] text-muted">{e.sha256}</span></Row>
            </dl>
          </Card>
          <div className="space-y-6">
            <Card title="Lint" testId="lint-findings">
              {e.findings.length ? (
                <ul className="space-y-3">{e.findings.map((f) => (
                  <li key={f.rule} className="text-[13.5px]"><p className="flex items-center gap-2"><span className={"mono rounded px-1.5 py-0.5 text-[11px] font-semibold " + (f.severity === "error" ? "bg-red-600 text-white" : "bg-amber-100 text-amber-900")}>{f.rule}</span><span className="font-medium">{LINT_RULES[f.rule]?.title}</span></p><p className="mt-1 text-sub">{f.message}</p></li>
                ))}</ul>
              ) : <p className="text-[13.5px] text-emerald-800">No findings. This contract declares everything a runtime needs to decide safely.</p>}
              {e.errors ? <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-800">Policies with <span className="mono">deny_lint_errors</span> (the sample default) deny every call to an effect whose contract fails lint.</p> : null}
            </Card>
            <Card title="MCP tool definition">
              <pre data-testid="mcp-preview" className="mono max-h-[300px] overflow-auto whitespace-pre-wrap break-words rounded-xl bg-midnight p-4 text-[11.5px] leading-relaxed text-white/85">{JSON.stringify({ name: tool.name, annotations: tool.annotations, description: tool.description }, null, 2)}</pre>
            </Card>
          </div>
        </div>
        <Card title="Raw contract">
          <pre className="mono max-h-[420px] overflow-auto rounded-xl bg-paper p-4 text-[12px] leading-relaxed text-ink">{JSON.stringify(c, null, 2)}</pre>
        </Card>
      </div>
    </AppShell>
  );
}
