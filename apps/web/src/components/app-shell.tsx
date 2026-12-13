import Link from "next/link";
import { Logo } from "./ui";

const NAV = [
  { href: "/registry", label: "Contract registry", icon: "M6 3h9l4 4v14H6zM9 11h7M9 15h5" },
  { href: "/simulator", label: "Decision simulator", icon: "M5 12h4l2-6 2 12 2-6h4" },
  { href: "/policy", label: "Policy", icon: "M12 3 4 6v6c0 5 3.4 8.4 8 9 4.6-.6 8-4 8-9V6l-8-3Zm0 6v4m0 3h.01" },
  { href: "/evidence", label: "Evidence log", icon: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" },
  { href: "/verify", label: "Verify", icon: "M12 3 4 6v6c0 5 3.4 8.4 8 9 4.6-.6 8-4 8-9V6l-8-3Zm-3 9 2 2 4-4" },
  { href: "/settings", label: "Settings & billing", icon: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.3l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-2.2-1.3L14.3 3h-4l-.4 2.4a7.6 7.6 0 0 0-2.2 1.3l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.6l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 2.2 1.3l.4 2.4h4l.4-2.4a7.6 7.6 0 0 0 2.2-1.3l2.4 1 2-3.4-2-1.6c.1-.4.1-.9.1-1.3Z" }
];

function Icon({ d }: { d: string }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
}

export function AppShell({ active, children }: { active: string; children: React.ReactNode }) {
  const isActive = (href: string) => active === href || active.startsWith(href + "/");
  return (
    <div className="min-h-screen bg-paper md:flex">
      <div className="hidden w-[244px] shrink-0 bg-midnight md:block">
        <aside className="sticky top-0 flex h-screen flex-col px-4 py-5 text-white">
          <div className="px-2"><Logo /></div>
          <nav aria-label="Primary" className="mt-8 space-y-1">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} aria-current={isActive(n.href) ? "page" : undefined} className={"flex items-center gap-3 rounded-[10px] px-3 py-2 text-[14px] transition " + (isActive(n.href) ? "bg-white/[0.09] font-medium text-white" : "text-white/60 hover:bg-white/[0.05] hover:text-white")}>
                <Icon d={n.icon} />
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="mt-auto rounded-xl border border-white/[0.08] bg-panel p-3 text-[12px] leading-relaxed text-white/55">
            <p className="font-medium text-white/80">Self-hosted · SQLite</p>
            <p className="mt-1">Spec <span className="mono text-branch">effectabi.contract.v1</span></p>
            <a className="mt-1 inline-block text-branch hover:underline" href="/api/mcp">MCP export ↗</a>
          </div>
        </aside>
      </div>
      <header className="sticky top-0 z-30 bg-midnight px-4 pb-2 pt-3 text-white md:hidden">
        <Logo size={26} />
        <nav aria-label="Primary" className="-mx-1 mt-2 flex gap-1 overflow-x-auto pb-1">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={isActive(n.href) ? "page" : undefined} className={"whitespace-nowrap rounded-lg px-3 py-1.5 text-[13px] " + (isActive(n.href) ? "bg-white/10 text-white" : "text-white/65")}>{n.label}</Link>
          ))}
        </nav>
      </header>
      <main className="min-w-0 flex-1">{children}</main>
    </div>
  );
}
