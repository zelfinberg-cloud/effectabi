import { DEMO_KEY, keyIdFor } from "@effectabi/core";
import { json } from "@/server/security/http";

export function GET() {
  return json({ keys: [{ alg: "Ed25519", key_id: keyIdFor(DEMO_KEY.publicKey), public_key: DEMO_KEY.publicKey, use: "simulated sample evidence (public key; anyone can sign with the demo seed, so it proves integrity, not identity)" }] }, 200, { "Cache-Control": "public, max-age=300" });
}
