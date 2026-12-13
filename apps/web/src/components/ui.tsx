import Link from "next/link";

export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="15" fill="#1C2431" />
      <path d="M18 14h20l8 8v28H18z" fill="none" stroke="#F8FAFC" strokeWidth="4" strokeLinejoin="round" />
      <path d="M25 28h14M25 36h9" stroke="#F8FAFC" strokeWidth="4" strokeLinecap="round" />
      <circle cx="44" cy="44" r="11" fill="#FBBF24" />
      <path d="m39 44 3.5 3.5L49 41" fill="none" stroke="#1C2431" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ dark = true, size = 28 }: { dark?: boolean; size?: number }) {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="EffectABI home">
      <LogoMark size={size} />
      <span className={"text-[15.5px] font-semibold tracking-tight " + (dark ? "text-white" : "text-ink")}>Effect<span className="text-branch">ABI</span></span>
    </Link>
  );
}

export function Card({ title, action, children, className = "", padded = true, testId }: { title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string; padded?: boolean; testId?: string }) {
  return (
    <section data-testid={testId} className={"min-w-0 rounded-2xl border border-line bg-surface shadow-[0_1px_2px_rgba(15,23,42,0.04)] " + className}>
      {title && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <h2 className="text-[14.5px] font-semibold text-ink">{title}</h2>
          {action}
        </div>
      )}
      <div className={padded ? "p-5" : ""}>{children}</div>
    </section>
  );
}

export function PageHeader({ eyebrow, title, children, sub }: { eyebrow: string; title: React.ReactNode; children?: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line bg-surface px-5 py-6 md:px-10">
      <div className="min-w-0">
        <p className="mono text-[11px] uppercase tracking-[0.16em] text-muted">{eyebrow}</p>
        <h1 className="mt-1.5 break-words text-[24px] font-bold tracking-tight text-ink md:text-[27px]">{title}</h1>
        {sub && <div className="mt-1 text-[13.5px] text-sub">{sub}</div>}
      </div>
      {children}
    </div>
  );
}

export function SimBanner({ children }: { children?: React.ReactNode }) {
  return (
    <div role="note" data-testid="sim-banner" className="flex items-start gap-2.5 rounded-xl border border-amber-300/70 bg-amber-50 px-4 py-3 text-[13.5px] text-amber-900">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="mt-0.5 shrink-0" aria-hidden="true"><path d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /></svg>
      <p><strong className="font-semibold">Sample data.</strong> {children ?? <>Harbor &amp; Pine is a fictional shop. Its contracts, agents, charges and emails are simulated; nothing here calls a real service. Evidence is signed with the public demo key.</>}</p>
    </div>
  );
}

export function Kpi({ label, value, hint, tone = "default", testId }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: "default" | "bad" | "good" | "warn"; testId?: string }) {
  const color = tone === "bad" ? "text-red-600" : tone === "good" ? "text-emerald-600" : tone === "warn" ? "text-amber-700" : "text-ink";
  return (
    <div data-testid={testId} className="rounded-2xl border border-line bg-surface px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <p className="text-[12.5px] font-medium text-muted">{label}</p>
      <p className={"tabular mt-1 text-[26px] font-bold tracking-tight " + color}>{value}</p>
      {hint && <p className="mt-0.5 text-[12.5px] text-muted">{hint}</p>}
    </div>
  );
}

export function Button({ href, children, variant = "primary", testId }: { href: string; children: React.ReactNode; variant?: "primary" | "ghost" | "dark" | "light"; testId?: string }) {
  const cls = variant === "primary" ? "bg-branch text-midnight hover:bg-amber-300" : variant === "dark" ? "bg-ink text-white hover:bg-ink/90" : variant === "light" ? "border border-white/15 bg-white/[0.06] text-white hover:bg-white/[0.12]" : "border border-line bg-surface text-ink hover:bg-paper";
  return <Link href={href} data-testid={testId} className={"inline-flex items-center gap-2 rounded-[10px] px-4 py-2 text-[14px] font-semibold transition " + cls}>{children}</Link>;
}

const DEC: Record<string, [string, string, string]> = {
  allow: ["bg-emerald-50 text-emerald-800 ring-emerald-200", "bg-emerald-500", "Allow"],
  approve: ["bg-amber-50 text-amber-900 ring-amber-300", "bg-amber-500", "Needs approval"],
  deny: ["bg-red-50 text-red-700 ring-red-200", "bg-red-500", "Deny"]
};

export function DecisionBadge({ decision }: { decision: string }) {
  const m = DEC[decision] ?? DEC.deny!;
  return <span data-testid="decision" data-decision={decision} className={"inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] font-semibold ring-1 ring-inset " + m[0]}><span className={"size-1.5 rounded-full " + m[1]} />{m[2]}</span>;
}

const REV: Record<string, string> = {
  reversible: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  compensatable: "bg-sky-50 text-sky-800 ring-sky-200",
  irreversible: "bg-red-50 text-red-700 ring-red-200"
};
export function RevBadge({ value }: { value: string }) {
  return <span className={"mono inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider ring-1 ring-inset " + (REV[value] ?? REV.irreversible)}>{value}</span>;
}

export function Tag({ children }: { children: React.ReactNode }) {
  return <span className="mono inline-flex shrink-0 items-center rounded-md bg-paper px-1.5 py-0.5 text-[11px] text-sub ring-1 ring-inset ring-line">{children}</span>;
}

export function LintBadge({ errors, warnings }: { errors: number; warnings: number }) {
  if (errors) return <span data-testid="lint-badge" data-state="error" className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-red-600 px-2.5 py-0.5 text-[12px] font-semibold text-white">✕ {errors} lint error{errors > 1 ? "s" : ""}</span>;
  if (warnings) return <span data-testid="lint-badge" data-state="warning" className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-amber-100 px-2.5 py-0.5 text-[12px] font-semibold text-amber-900">{warnings} warning{warnings > 1 ? "s" : ""}</span>;
  return <span data-testid="lint-badge" data-state="clean" className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-0.5 text-[12px] font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-200">✓ Clean</span>;
}

export function SignatureBadge({ valid, label }: { valid: boolean; label: string }) {
  return (
    <span data-testid="signature-badge" data-valid={valid ? "true" : "false"} className={"mono inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11.5px] font-medium ring-1 ring-inset " + (valid ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-red-50 text-red-700 ring-red-200")}>
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">{valid ? <path d="M12 3 4 6v6c0 5 3.4 8.4 8 9 4.6-.6 8-4 8-9V6l-8-3Zm-3 9 2 2 4-4" /> : <path d="M12 3 4 6v6c0 5 3.4 8.4 8 9 4.6-.6 8-4 8-9V6l-8-3Zm-2.5 6.5 5 5m0-5-5 5" />}</svg>
      {label}
    </span>
  );
}

export function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC", hour12: false }) + " UTC";
}
