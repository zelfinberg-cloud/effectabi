import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { PageHeader } from "@/components/ui";
import { Verifier } from "@/components/verifier";

export const metadata: Metadata = { title: "Verify" };

export default function VerifyPage() {
  return (
    <AppShell active="/verify">
      <PageHeader eyebrow="Verify" title="Verify an evidence chain" sub={<>Checks every Ed25519 signature over RFC 8785 canonical JSON, sequence numbers and SHA-256 links. Same check as <span className="mono">effectabi verify</span>.</>} />
      <div className="px-5 py-6 md:px-10"><Verifier /></div>
    </AppShell>
  );
}
