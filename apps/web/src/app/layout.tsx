import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "EffectABI: side-effect contracts for AI agents", template: "%s · EffectABI" },
  description: "Open-source, portable side-effect contracts for AI agents and services. Declare idempotency, reversibility, preconditions, scopes, limits and evidence for every effectful operation; get allow / approve / deny decisions and signed evidence.",
  icons: { icon: "/icon.svg" }
};

export const viewport: Viewport = { themeColor: "#0c1017", width: "device-width", initialScale: 1 };

/** Rendered per request so the proxy's CSP nonce reaches Next.js scripts. */
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await headers();
  return (
    <html lang="en">
      <body className="min-h-screen bg-paper font-sans text-ink">{children}</body>
    </html>
  );
}
