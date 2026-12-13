"use client";

import { useState } from "react";

interface Verification { valid: boolean; count: number; head: string | null; errors: { seq: number; reason: string }[]; keys: string[] }

export function Verifier() {
  const [text, setText] = useState("");
  const [result, setResult] = useState<Verification | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function loadSample() {
    const res = await fetch("/api/evidence");
    setText(JSON.stringify(await res.json(), null, 2));
    setResult(null); setError(null);
  }
  function tamper() {
    try {
      const chain = JSON.parse(text);
      const target = chain.find((r: { outcome?: string }) => r.outcome === "blocked") ?? chain[0];
      target.decision = "allow";
      target.outcome = "executed";
      setText(JSON.stringify(chain, null, 2));
      setResult(null);
    } catch { setError("Load a chain first."); }
  }
  async function verify() {
    let body: unknown;
    try { body = JSON.parse(text); } catch (e) { setError("Not valid JSON: " + (e as Error).message); setResult(null); return; }
    setBusy(true);
    const res = await fetch("/api/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const json = await res.json();
    setBusy(false);
    if (!res.ok) { setError(json?.error?.message ?? "Verification failed."); setResult(null); return; }
    setError(null); setResult(json);
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
      <section className="min-w-0 rounded-2xl border border-line bg-surface p-5">
        <div className="flex flex-wrap gap-2">
          <button type="button" data-testid="load-sample" onClick={loadSample} className="rounded-[10px] border border-line px-3.5 py-1.5 text-[13.5px] font-semibold hover:bg-paper">Load sample chain</button>
          <button type="button" data-testid="tamper" onClick={tamper} className="rounded-[10px] border border-red-200 px-3.5 py-1.5 text-[13.5px] font-semibold text-red-700 hover:bg-red-50">Tamper: flip a blocked record to executed</button>
        </div>
        <label htmlFor="chain" className="mt-4 block text-[12.5px] font-medium text-muted">Evidence chain (JSON array of effectabi.evidence.v1 records)</label>
        <textarea id="chain" data-testid="chain-input" spellCheck={false} value={text} onChange={(e) => { setText(e.target.value); setResult(null); }} className="mono mt-2 h-[440px] w-full resize-y rounded-xl border border-line bg-midnight p-4 text-[11.5px] leading-relaxed text-white/90 outline-none focus:ring-2 focus:ring-branch" />
        <button type="button" data-testid="verify" onClick={verify} disabled={busy || !text.trim()} className="mt-3 rounded-[10px] bg-ink px-4 py-2 text-[14px] font-semibold text-white hover:bg-ink/90 disabled:opacity-50">{busy ? "Verifying…" : "Verify signatures and hash chain"}</button>
      </section>
      <section className="min-w-0 rounded-2xl border border-line bg-surface p-5" aria-live="polite">
        <h2 className="text-[14.5px] font-semibold">Result</h2>
        {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-800">{error}</p>}
        {!result && !error && <p className="mt-3 text-[13.5px] text-muted">Load the sample chain, verify it, then tamper with one record and verify again.</p>}
        {result && (
          <div data-testid="verify-result" data-overall={result.valid ? "VALID" : "INVALID"} className="mt-3">
            <p className={"text-[28px] font-bold tracking-tight " + (result.valid ? "text-emerald-700" : "text-red-700")}>{result.valid ? "✓ VALID" : "✕ INVALID"}</p>
            <dl className="mt-3 grid gap-2 text-[13px] sm:grid-cols-[120px_1fr]">
              <dt className="text-muted">Records</dt><dd>{result.count}</dd>
              <dt className="text-muted">Signer keys</dt><dd className="mono text-[12px]">{result.keys.join(", ") || "none"}</dd>
              <dt className="text-muted">Head SHA-256</dt><dd className="mono break-all text-[11.5px]">{result.head ?? "—"}</dd>
            </dl>
            {result.errors.length > 0 && <ul className="mt-4 space-y-2">{result.errors.map((e, i) => <li key={i} className="rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-800"><span className="mono font-semibold">seq {e.seq}</span> · {e.reason}</li>)}</ul>}
          </div>
        )}
      </section>
    </div>
  );
}
