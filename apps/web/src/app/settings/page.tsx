import type { Metadata } from "next";
import { DEMO_KEY, keyIdFor } from "@effectabi/core";
import { AppShell } from "@/components/app-shell";
import { CheckoutButton } from "@/components/checkout-button";
import { Card, PageHeader } from "@/components/ui";
import { getRepository } from "@/server/context";
import { billingConfigured, currentPlan, PLANS } from "@/server/services/billing";

export const metadata: Metadata = { title: "Settings & billing" };

export default async function SettingsPage() {
  const repo = await getRepository();
  const plan = currentPlan(repo);
  const configured = billingConfigured();
  return (
    <AppShell active="/settings">
      <PageHeader eyebrow="Workspace" title="Settings & billing" sub={<>Current plan: <strong className="text-ink" data-testid="current-plan">{PLANS.find((p) => p.id === plan)?.name ?? plan}</strong></>} />
      <div className="space-y-6 px-5 py-6 md:px-10">
        {!configured && <p role="note" data-testid="billing-note" className="rounded-xl border border-line bg-surface px-4 py-3 text-[13.5px] text-sub">Billing is not configured on this server. Checkout returns <span className="mono">503</span> until <span className="mono text-[12.5px]">PADDLE_API_KEY</span>, <span className="mono text-[12.5px]">PADDLE_WEBHOOK_SECRET</span> and the price ids are set. The open-source spec, SDK, CLI and Action never need a plan.</p>}
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {PLANS.map((p) => (
            <div key={p.id} className={"flex flex-col rounded-2xl border bg-surface p-5 " + (p.id === "team" ? "border-branch-deep ring-1 ring-branch-deep" : "border-line")} data-testid={"plan-" + p.id}>
              <h2 className="text-[15px] font-semibold">{p.name}</h2>
              <p className="mt-1"><span className="text-[28px] font-bold tracking-tight">${p.price}</span><span className="text-[13px] text-muted">{p.price ? " / month" : ""}</span></p>
              <p className="mt-1 text-[13px] text-sub">{p.blurb}</p>
              <ul className="mt-3 flex-1 space-y-1 text-[12.5px] text-sub">{p.features.map((f) => <li key={f}>✓ {f}</li>)}</ul>
              <div className="mt-4">{p.id === "community" ? <p className="rounded-[10px] bg-paper px-4 py-2 text-center text-[13px] font-medium text-sub">Always free</p> : <CheckoutButton plan={p.id} label={"Choose " + p.name} />}</div>
            </div>
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="Signing">
            <dl className="grid gap-2 text-[13px] sm:grid-cols-[150px_1fr]">
              <dt className="text-muted">Demo key id</dt><dd className="mono break-all">{keyIdFor(DEMO_KEY.publicKey)}</dd>
              <dt className="text-muted">Public key</dt><dd className="mono break-all text-[12px]">{DEMO_KEY.publicKey}</dd>
              <dt className="text-muted">Published at</dt><dd><a className="text-link hover:underline" href="/.well-known/effectabi-keys.json">/.well-known/effectabi-keys.json</a></dd>
            </dl>
            <p className="mt-3 text-[12.5px] text-muted">Sample evidence uses a public demo key, which proves integrity but not identity. In production, pass your own Ed25519 private key to <span className="mono">createRuntime({"{"} signingKey {"}"})</span> and pin its key id with <span className="mono">effectabi verify --trust</span>.</p>
          </Card>
          <Card title="Environment">
            <ul className="mono space-y-1.5 text-[12px] text-sub">
              <li>DATABASE_URL=file:./.data/effectabi.db</li>
              <li>EFFECTABI_ADMIN_TOKEN=… <span className="font-sans text-muted">(require a bearer token for writes)</span></li>
              <li>EFFECTABI_DEMO=false <span className="font-sans text-muted">(skip the sample policy and evidence)</span></li>
              <li>PADDLE_API_KEY / PADDLE_WEBHOOK_SECRET / PADDLE_PRICE_PRO|TEAM|SCALE</li>
            </ul>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
