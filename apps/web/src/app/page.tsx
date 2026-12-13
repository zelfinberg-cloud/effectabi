import Link from "next/link";
import { Button, Logo } from "@/components/ui";
import { PLANS } from "@/server/services/plans";

const STEPS = [
  { n: "01", t: "Declare", d: "Every effectful operation ships a small JSON contract: idempotency key, reversibility and compensation, preconditions, scopes, caps, rate and blast radius, evidence." },
  { n: "02", t: "Lint", d: "The CLI and GitHub Action reject dangerous contracts before they merge: irreversible with no approval, global blast radius, no scopes, missing compensation." },
  { n: "03", t: "Decide", d: "Before an agent acts, the runtime reads the contract and your policy and answers allow, needs approval or deny, with reasons a human can read." },
  { n: "04", t: "Prove", d: "Every attempt, including blocked and replayed ones, emits an evidence record: RFC 8785 canonical JSON, SHA-256 hash-chained, signed with Ed25519." }
];

const FEATURES = [
  { t: "defineEffect() SDK", d: "Wrap any async function. Idempotency keys live in node:sqlite, so a retried refund returns the stored result instead of paying twice." },
  { t: "Approval without guesswork", d: "Caps carry two numbers: auto-run up to approve_above, hard stop at max. A $35 refund runs; $120 waits for a human; $800 never happens." },
  { t: "Compensation registry", d: "Compensatable effects name their undo action. runtime.compensate(key) runs it once and records it in the same evidence chain." },
  { t: "MCP-native", d: "export-mcp turns contracts into MCP tool definitions with destructiveHint, idempotentHint and a plain-language risk summary every model can read." },
  { t: "CI gate", d: "A GitHub Action lints every *.effect.json in the repo and fails pull requests that add unsafe effects, with file annotations and a job summary." },
  { t: "Offline and deterministic", d: "No network, no model calls. The same contract, input, policy and counters always produce the same decision." }
];

const CONTRACT = [
  ["id", "\"payments.refund_charge\""],
  ["reversibility", "{ class: \"irreversible\" }"],
  ["idempotency", "{ key: \"{charge_id}:{amount_cents}\" }"],
  ["preconditions", "order.status in [delivered, late, lost]"],
  ["authorization", "{ scopes: [payments:refund], approval: above_limit }"],
  ["caps", "amount_cents ≤ 5000 auto · ≤ 50000 hard max"],
  ["evidence", "[charge_id, amount_cents, reason, refund_id]"]
];

const CODE = [
  'import { createRuntime, DEFAULT_POLICY } from "@effectabi/core";',
  'import refundContract from "./effects/payments.refund_charge.effect.json";',
  "",
  'const rt = createRuntime({ policy: DEFAULT_POLICY, signingKey, path: "effects.db" });',
  "",
  "const refund = rt.define(refundContract, async (input) => {",
  "  const r = await processor.refunds.create(input);   // your code",
  "  return { refund_id: r.id };",
  "});",
  "",
  "const out = await refund(",
  '  { charge_id: "ch_7f3a", amount_cents: 3500, reason: "late" },',
  '  { agent: { id: "support-agent", scopes: ["payments:refund"] },',
  '    context: { order: { status: "late" } } }',
  ");",
  "",
  'out.status;    // "executed" | "replayed" | "needs_approval" | "denied"',
  "out.evidence;  // signed effectabi.evidence.v1 record"
].join("\n");

export default function Landing() {
  return (
    <div className="bg-paper">
      <div className="relative overflow-hidden bg-midnight text-white">
        <div className="ea-glow pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="ea-grid pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent)]" aria-hidden="true" />
        <header className="relative mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
          <Logo />
          <nav aria-label="Site" className="flex items-center gap-1 text-[13.5px] text-white/70">
            <a href="#how" className="hidden rounded-lg px-3 py-1.5 hover:text-white sm:inline">How it works</a>
            <a href="#pricing" className="hidden rounded-lg px-3 py-1.5 hover:text-white sm:inline">Pricing</a>
            <a href="https://github.com/zelfinberg-cloud/effectabi" className="rounded-lg px-3 py-1.5 hover:text-white">GitHub</a>
            <Link href="/registry" className="ml-1 rounded-[10px] bg-white/10 px-3.5 py-1.5 font-medium text-white hover:bg-white/15">Open registry</Link>
          </nav>
        </header>
        <section className="relative mx-auto grid max-w-6xl gap-12 px-6 pb-20 pt-10 lg:grid-cols-[1.05fr_1fr] lg:pt-16">
          <div>
            <p className="mono inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11.5px] uppercase tracking-[0.14em] text-branch">Open source · Apache-2.0 · effectabi.contract.v1</p>
            <h1 className="mt-5 text-[40px] font-bold leading-[1.06] tracking-tight md:text-[54px]">Every side effect your agent can cause, <span className="text-branch">declared</span> before it runs.</h1>
            <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-white/70">EffectABI is a portable side-effect contract for AI agents and services. Runtimes read it to decide whether a charge, an email or a delete may auto-run, needs a human or must be blocked, and every execution leaves signed evidence.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button href="/simulator" testId="cta-demo">Try the decision simulator →</Button>
              <Button href="/registry" variant="light">Browse sample contracts</Button>
            </div>
            <pre className="mono mt-8 inline-block rounded-xl border border-white/10 bg-black/30 px-4 py-2.5 text-[13px] text-white/80"><span className="text-white/40">$</span> npx effectabi init &amp;&amp; npx effectabi lint</pre>
          </div>
          <div className="relative">
            <div className="rounded-2xl border border-white/10 bg-panel shadow-2xl shadow-black/40">
              <div className="flex items-center gap-1.5 border-b border-white/[0.07] px-4 py-3"><span className="size-2.5 rounded-full bg-white/15" /><span className="size-2.5 rounded-full bg-white/15" /><span className="size-2.5 rounded-full bg-white/15" /><span className="mono ml-3 truncate text-[11.5px] text-white/45">effects/payments.refund_charge.effect.json</span></div>
              <dl className="mono space-y-2 px-5 py-4 text-[12.5px]">
                {CONTRACT.map(([k, v]) => <div key={k} className="grid grid-cols-[118px_1fr] gap-3"><dt className="text-white/40">{k}</dt><dd className="text-white/85">{v}</dd></div>)}
              </dl>
              <div className="space-y-2 border-t border-white/[0.07] px-5 py-4 text-[13px]">
                {[["$35 refund, late order", "allow", "bg-emerald-400/15 text-emerald-300"], ["$120 goodwill refund", "needs approval", "bg-amber-400/15 text-amber-300"], ["$800 refund (an extra zero)", "deny · cap exceeded", "bg-red-400/15 text-red-300"]].map(([a, b, c]) => (
                  <div key={a} className="flex items-center justify-between gap-3"><span className="text-white/75">{a}</span><span className={"mono rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold " + c}>{b}</span></div>
                ))}
              </div>
            </div>
            <p className="mt-3 text-center text-[12px] text-white/50">Sample contract for a fictional shop. Decisions computed by the open-source engine.</p>
          </div>
        </section>
      </div>

      <section id="how" className="mx-auto max-w-6xl px-6 py-20">
        <p className="mono text-[12px] uppercase tracking-[0.16em] text-branch-deep">How it works</p>
        <h2 className="mt-2 max-w-2xl text-[30px] font-bold tracking-tight">An ABI for consequences: one contract every agent runtime can read.</h2>
        <ol className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s) => (
            <li key={s.n} className="rounded-2xl border border-line bg-surface p-5">
              <p className="mono text-[12px] text-branch-deep">{s.n}</p>
              <h3 className="mt-1 text-[17px] font-semibold">{s.t}</h3>
              <p className="mt-2 text-[14px] leading-relaxed text-sub">{s.d}</p>
            </li>
          ))}
        </ol>
        <div className="mt-12 grid gap-8 lg:grid-cols-[1fr_1.1fr]">
          <div className="grid gap-4 sm:grid-cols-2">
            {FEATURES.map((f) => (
              <div key={f.t} className="rounded-2xl border border-line bg-surface p-5">
                <h3 className="text-[15px] font-semibold">{f.t}</h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-sub">{f.d}</p>
              </div>
            ))}
          </div>
          <pre className="mono overflow-x-auto rounded-2xl bg-midnight p-5 text-[12.5px] leading-[1.8] text-white/85">{CODE}</pre>
        </div>
      </section>

      <section className="border-y border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-8 px-6 py-16 md:grid-cols-2">
          <div>
            <p className="mono text-[12px] uppercase tracking-[0.16em] text-branch-deep">Honest limitations</p>
            <h2 className="mt-2 text-[26px] font-bold tracking-tight">What EffectABI does not do</h2>
          </div>
          <ul className="space-y-4 text-[14.5px] leading-relaxed text-sub">
            <li><strong className="text-ink">No exactly-once guarantee.</strong> The idempotency store gives at-most-once execution per key inside one runtime. If your process dies after the processor charged but before the result is stored, a retry can run again; pass the same key to providers that support idempotency keys.</li>
            <li><strong className="text-ink">You could build this into your own runtime.</strong> The spec is small on purpose. The value is a shared, lintable format across agents, MCP servers and CI, not a secret algorithm.</li>
            <li><strong className="text-ink">Contracts are claims.</strong> A contract that says &ldquo;reversible&rdquo; is only as true as the code behind it. Lint catches unsafe declarations, not lying ones.</li>
          </ul>
        </div>
      </section>

      <section id="pricing" className="mx-auto max-w-6xl px-6 py-20">
        <p className="mono text-[12px] uppercase tracking-[0.16em] text-branch-deep">Pricing</p>
        <h2 className="mt-2 text-[30px] font-bold tracking-tight">Free to run yourself. Pay for the hosted registry and audit layer.</h2>
        <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {PLANS.map((p) => (
            <div key={p.id} className={"flex flex-col rounded-2xl border bg-surface p-5 " + (p.id === "team" ? "border-branch-deep ring-1 ring-branch-deep" : "border-line")}>
              <h3 className="text-[15px] font-semibold">{p.name}</h3>
              <p className="mt-1"><span className="text-[30px] font-bold tracking-tight">{"$" + p.price}</span><span className="text-[13px] text-muted">{p.price ? " / month" : ""}</span></p>
              <p className="mt-1 text-[13px] text-sub">{p.blurb}</p>
              <ul className="mt-3 space-y-1 text-[13px] text-sub">{p.features.map((f) => <li key={f}>✓ {f}</li>)}</ul>
            </div>
          ))}
        </div>
      </section>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-8 text-[13px] text-muted">
          <Logo dark={false} size={24} />
          <p>Apache-2.0 · Built by Zelfinberg Studios · All demo data is fictional.</p>
        </div>
      </footer>
    </div>
  );
}
