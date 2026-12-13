"use client";

import { useState } from "react";

type Kind = "payment" | "message" | "data" | "infra" | "api" | "identity" | "file";
type Radius = "single" | "tenant" | "global";
export interface PolicyShape { schema: "effectabi.policy.v1"; name: string; irreversible: "always" | "unless_bounded"; require_idempotency: boolean; approval_blast_radius: Radius[]; approval_kinds: Kind[]; deny_effects: string[]; deny_kinds: Kind[]; deny_lint_errors: boolean }
const KINDS: Kind[] = ["payment", "message", "data", "infra", "api", "identity", "file"];
const RADII: Radius[] = ["single", "tenant", "global"];

function Checks<T extends string>({ legend, values, selected, onChange, testId }: { legend: string; values: T[]; selected: T[]; onChange: (v: T[]) => void; testId: string }) {
  return (
    <fieldset data-testid={testId}>
      <legend className="text-[13.5px] font-semibold text-ink">{legend}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {values.map((v) => {
          const on = selected.includes(v);
          return (
            <label key={v} className={"mono cursor-pointer rounded-lg px-2.5 py-1 text-[12.5px] ring-1 ring-inset transition has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-link " + (on ? "bg-ink text-white ring-ink" : "bg-surface text-sub ring-line hover:bg-paper")}>
              <input type="checkbox" className="sr-only" checked={on} onChange={() => onChange(on ? selected.filter((x) => x !== v) : [...selected, v])} />{v}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function Toggle({ label, hint, checked, onChange, testId }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void; testId: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input type="checkbox" data-testid={testId} checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 size-4 accent-amber-600" />
      <span><span className="block text-[13.5px] font-semibold text-ink">{label}</span><span className="block text-[12.5px] text-muted">{hint}</span></span>
    </label>
  );
}

export function PolicyForm({ initial, sample }: { initial: PolicyShape; sample: PolicyShape }) {
  const [p, setP] = useState<PolicyShape>(initial);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof PolicyShape>(k: K, v: PolicyShape[K]) => { setP((x) => ({ ...x, [k]: v })); setMsg(null); };

  async function save(next = p) {
    setBusy(true);
    const res = await fetch("/api/policy", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(next) });
    const json = await res.json();
    setBusy(false);
    if (res.ok) { setP(json.policy); setMsg({ ok: true, text: "Saved. The simulator now uses policy " + json.policy.name + "." }); }
    else setMsg({ ok: false, text: (json?.error?.message ?? "Save failed.") + (json?.error?.details ? " " + json.error.details.map((d: { path: string; message: string }) => d.path + " " + d.message).join("; ") : "") });
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
      <form className="space-y-6 rounded-2xl border border-line bg-surface p-5" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <div>
          <label htmlFor="policy-name" className="text-[13.5px] font-semibold">Policy name</label>
          <input id="policy-name" data-testid="policy-name" value={p.name} onChange={(e) => set("name", e.target.value)} className="mono mt-2 block w-full rounded-[10px] border border-line bg-paper px-3 py-2 text-[13.5px]" />
        </div>
        <fieldset>
          <legend className="text-[13.5px] font-semibold">Irreversible effects</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {([["unless_bounded", "Allow when bounded", "Auto-run when the contract has an approval threshold and the call is under it."], ["always", "Always need approval", "Every irreversible call waits for a human, whatever the amount."]] as const).map(([v, t, h]) => (
              <label key={v} className={"cursor-pointer rounded-xl border p-3 transition has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-link " + (p.irreversible === v ? "border-branch-deep bg-amber-50/60 ring-1 ring-branch-deep" : "border-line hover:bg-paper")}>
                <input type="radio" name="irreversible" data-testid={"irreversible-" + v} value={v} checked={p.irreversible === v} onChange={() => set("irreversible", v)} className="sr-only" />
                <span className="block text-[13.5px] font-semibold">{t}</span><span className="mt-0.5 block text-[12.5px] text-muted">{h}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <Toggle testId="require-idempotency" label="Require idempotency" hint="Effects with no idempotency that are not replay-safe need approval." checked={p.require_idempotency} onChange={(v) => set("require_idempotency", v)} />
          <Toggle testId="deny-lint" label="Deny unsafe contracts" hint="Any effect whose contract fails lint is denied." checked={p.deny_lint_errors} onChange={(v) => set("deny_lint_errors", v)} />
        </div>
        <Checks testId="approval-radius" legend="Blast radius that needs approval" values={RADII} selected={p.approval_blast_radius} onChange={(v) => set("approval_blast_radius", v)} />
        <Checks testId="approval-kinds" legend="Kinds that always need approval" values={KINDS} selected={p.approval_kinds} onChange={(v) => set("approval_kinds", v)} />
        <Checks testId="deny-kinds" legend="Kinds that are denied" values={KINDS} selected={p.deny_kinds} onChange={(v) => set("deny_kinds", v)} />
        <div>
          <label htmlFor="deny-effects" className="text-[13.5px] font-semibold">Denied effects <span className="font-normal text-muted">(one glob per line, e.g. data.purge_*)</span></label>
          <textarea id="deny-effects" data-testid="deny-effects" rows={3} value={p.deny_effects.join("\n")} onChange={(e) => set("deny_effects", e.target.value.split("\n").map((s) => s.trim()).filter(Boolean))} className="mono mt-2 block w-full rounded-[10px] border border-line bg-paper px-3 py-2 text-[13px]" />
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
          <button type="submit" data-testid="save-policy" disabled={busy} className="rounded-[10px] bg-ink px-4 py-2 text-[14px] font-semibold text-white hover:bg-ink/90 disabled:opacity-50">{busy ? "Saving…" : "Save policy"}</button>
          <button type="button" data-testid="reset-policy" onClick={() => { setP(sample); void save(sample); }} className="rounded-[10px] border border-line px-4 py-2 text-[14px] font-semibold text-ink hover:bg-paper">Restore sample policy</button>
          {msg && <p role="status" data-testid="policy-msg" className={"text-[13px] " + (msg.ok ? "text-emerald-700" : "text-red-700")}>{msg.text}</p>}
        </div>
      </form>
      <section className="min-w-0 rounded-2xl border border-line bg-surface">
        <h2 className="border-b border-line px-5 py-3.5 text-[14.5px] font-semibold">effectabi.policy.v1</h2>
        <pre data-testid="policy-json" className="mono overflow-auto p-5 text-[12px] leading-relaxed text-ink">{JSON.stringify(p, null, 2)}</pre>
      </section>
    </div>
  );
}
