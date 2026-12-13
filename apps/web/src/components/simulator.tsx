"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { DecisionBadge } from "./ui";

interface Reason { code: string; decision: string; message: string }
interface Step { index: number; effect: string; decision: string; note?: string; reasons: Reason[] }
interface Result { title: string; agent: string; steps: Step[]; summary: { allow: number; approve: number; deny: number; total: number } }
interface PlanLike { id: string; title: string }

export function Simulator({ plans }: { plans: (PlanLike & Record<string, unknown>)[] }) {
  const [planId, setPlanId] = useState(plans[0]!.id);
  const [text, setText] = useState(() => JSON.stringify(plans[0], null, 2));
  const [result, setResult] = useState<Result | null>(null);
  const [policy, setPolicy] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);

  const evaluate = useCallback(async (source: string) => {
    const mine = ++seq.current;
    let body: unknown;
    try { body = JSON.parse(source); } catch (e) { setError("Plan is not valid JSON: " + (e as Error).message); return; }
    setBusy(true);
    const res = await fetch("/api/plan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const json = await res.json();
    if (mine !== seq.current) return;
    setBusy(false);
    if (!res.ok) { setError((json?.error?.message ?? "Evaluation failed.") + (json?.error?.details ? " " + json.error.details.slice(0, 3).map((d: { path: string; message: string }) => d.path + " " + d.message).join("; ") : "")); return; }
    setError(null);
    setResult(json.result);
    setPolicy(json.policy);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => { void evaluate(text); }, 350);
    return () => clearTimeout(t);
  }, [text, evaluate]);

  function pick(id: string) {
    setPlanId(id);
    setText(JSON.stringify(plans.find((p) => p.id === id), null, 2));
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <section className="min-w-0 rounded-2xl border border-line bg-surface">
        <div className="border-b border-line px-5 py-3.5">
          <label htmlFor="plan-select" className="text-[14.5px] font-semibold">Agent plan</label>
          <select id="plan-select" data-testid="plan-select" value={planId} onChange={(e) => pick(e.target.value)} className="mt-2 block w-full rounded-[10px] border border-line bg-paper px-3 py-2 text-[14px]">
            {plans.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </div>
        <div className="p-5">
          <label htmlFor="plan-editor" className="text-[12.5px] font-medium text-muted">effectabi.plan.v1 — edit any value and decisions update live</label>
          <textarea id="plan-editor" data-testid="plan-editor" spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} className="mono mt-2 h-[460px] w-full resize-y rounded-xl border border-line bg-midnight p-4 text-[12px] leading-relaxed text-white/90 outline-none focus:ring-2 focus:ring-branch" />
        </div>
      </section>
      <section className="min-w-0 rounded-2xl border border-line bg-surface" aria-live="polite">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <h2 className="text-[14.5px] font-semibold">Decisions {busy && <span className="ml-2 text-[12px] font-normal text-muted">evaluating…</span>}</h2>
          {policy && <span className="text-[12.5px] text-muted">policy <Link href="/policy" className="mono text-link hover:underline">{policy}</Link></span>}
        </div>
        {error && <p role="alert" data-testid="plan-error" className="m-5 rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-800">{error}</p>}
        {result && (
          <div className="p-5">
            <div className="grid grid-cols-3 gap-3">
              <div data-testid="sum-allow" className="rounded-xl bg-emerald-50 px-4 py-3"><p className="text-[12px] font-medium text-emerald-800">Allow</p><p className="tabular text-[24px] font-bold text-emerald-700">{result.summary.allow}</p></div>
              <div data-testid="sum-approve" className="rounded-xl bg-amber-50 px-4 py-3"><p className="text-[12px] font-medium text-amber-900">Needs approval</p><p className="tabular text-[24px] font-bold text-amber-700">{result.summary.approve}</p></div>
              <div data-testid="sum-deny" className="rounded-xl bg-red-50 px-4 py-3"><p className="text-[12px] font-medium text-red-800">Deny</p><p className="tabular text-[24px] font-bold text-red-700">{result.summary.deny}</p></div>
            </div>
            <ol className="mt-5 space-y-3">
              {result.steps.map((s) => (
                <li key={s.index} data-testid="step-row" data-decision={s.decision} className={"rounded-xl border px-4 py-3 " + (s.decision === "deny" ? "border-red-200 bg-red-50/40" : s.decision === "approve" ? "border-amber-200 bg-amber-50/40" : "border-line")}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0"><span className="mono mr-2 text-[12px] text-muted">{s.index + 1}</span><Link href={"/registry/" + s.effect} className="mono text-[13.5px] font-semibold text-ink hover:underline">{s.effect}</Link>{s.note && <span className="ml-2 text-[13px] text-sub">{s.note}</span>}</p>
                    <DecisionBadge decision={s.decision} />
                  </div>
                  <ul className="mt-2 space-y-1">
                    {s.reasons.map((r, i) => <li key={i} className="text-[13px] text-sub"><span className={"mono mr-2 text-[11px] font-semibold " + (r.decision === "deny" ? "text-red-700" : r.decision === "approve" ? "text-amber-800" : "text-emerald-700")}>{r.code}</span>{r.message}</li>)}
                  </ul>
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>
    </div>
  );
}
