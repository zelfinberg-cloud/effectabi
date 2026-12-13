import { EabiError } from "./crypto/errors.js";
import { base64urlDecodeStrict } from "./crypto/encoding.js";
import { keyPairFromSeed, publicKeyFromPrivate, signBytes, verifyBytesSync } from "./crypto/ed25519.js";
import { artifactSha256, sha256Canonical, sha256Hex, withoutSignature } from "./crypto/hash.js";
import { canonicalBytes, type JsonValue } from "./crypto/jcs.js";
import type { EffectContract, EvidenceRecord, Signer } from "./types.js";
import { getPath } from "./util.js";

export function keyIdFor(publicKey: string): string {
  return sha256Hex(base64urlDecodeStrict(publicKey, 32)).slice(0, 16);
}

export function signerFor(privateKey: string): Signer {
  const public_key = publicKeyFromPrivate(privateKey);
  return { alg: "Ed25519", key_id: keyIdFor(public_key), public_key };
}

/** The public demo key used for simulated fixtures. Anyone can sign with it; it proves integrity, not identity. */
export const DEMO_KEY = keyPairFromSeed(Uint8Array.from(sha256Hex("effectabi public demo key v1").match(/../g)!.map((h) => parseInt(h, 16))));

export function signDocument<T extends { signer: Signer; signature?: string }>(doc: T, privateKey: string): T {
  const unsigned = { ...withoutSignature(doc), signer: signerFor(privateKey) } as T;
  return { ...unsigned, signature: signBytes(canonicalBytes(unsigned), privateKey) };
}

export interface VerifyResult { valid: boolean; reason: string; sha256: string }

/** Verifies an Ed25519 signature over RFC 8785 JCS(document without "signature"). */
export function verifyDocument(doc: { signer?: Signer; signature?: string }): VerifyResult {
  const sha = artifactSha256(doc);
  if (!doc.signer || typeof doc.signature !== "string") return { valid: false, reason: "Record is unsigned.", sha256: sha };
  if (doc.signer.alg !== "Ed25519") return { valid: false, reason: "Unsupported signature algorithm.", sha256: sha };
  try {
    if (keyIdFor(doc.signer.public_key) !== doc.signer.key_id) return { valid: false, reason: "key_id does not match public_key.", sha256: sha };
    const ok = verifyBytesSync(canonicalBytes(withoutSignature(doc)), doc.signature, doc.signer.public_key);
    return ok ? { valid: true, reason: "Signature valid.", sha256: sha } : { valid: false, reason: "Signature does not match record contents.", sha256: sha };
  } catch (e) {
    return { valid: false, reason: (e as Error).message, sha256: sha };
  }
}

export const evidenceSha256 = (r: EvidenceRecord) => artifactSha256(r);

/** Picks the contract's evidence fields from { input, context, result }; redacted fields are replaced by their SHA-256. */
export function collectEvidence(c: EffectContract, scope: { input: unknown; context: unknown; result?: unknown }): { [key: string]: JsonValue } {
  const out: { [key: string]: JsonValue } = {};
  const redact = new Set(c.evidence.redact ?? []);
  for (const path of c.evidence.fields) {
    const v = getPath(scope, path);
    if (v === undefined) continue;
    out[path] = redact.has(path) ? "sha256:" + sha256Canonical(v) : v;
  }
  for (const path of redact) {
    if (out[path] !== undefined) continue;
    const v = getPath(scope, path);
    if (v !== undefined) out[path] = "sha256:" + sha256Canonical(v);
  }
  return out;
}

export type EvidenceBody = Omit<EvidenceRecord, "schema" | "seq" | "prev_sha256" | "signer" | "signature">;

export function nextEvidence(prev: EvidenceRecord | undefined, body: EvidenceBody, privateKey: string): EvidenceRecord {
  const draft: EvidenceRecord = { schema: "effectabi.evidence.v1", seq: prev ? prev.seq + 1 : 1, prev_sha256: prev ? evidenceSha256(prev) : null, ...body, signer: signerFor(privateKey) };
  return signDocument(draft, privateKey);
}

export interface ChainVerification { valid: boolean; count: number; head: string | null; errors: { seq: number; reason: string }[]; keys: string[] }

/** Verifies every record's signature, sequence continuity and prev_sha256 links. Optionally pins trusted key ids. */
export function verifyEvidenceChain(records: unknown, opts: { trustedKeyIds?: string[] } = {}): ChainVerification {
  if (!Array.isArray(records)) throw new EabiError("INVALID_CHAIN", "An evidence chain must be a JSON array of effectabi.evidence.v1 records.");
  const errors: { seq: number; reason: string }[] = [];
  const keys = new Set<string>();
  let prev: EvidenceRecord | undefined;
  (records as EvidenceRecord[]).forEach((r, i) => {
    const seq = typeof r?.seq === "number" ? r.seq : i + 1;
    if (!r || typeof r !== "object" || r.schema !== "effectabi.evidence.v1") { errors.push({ seq, reason: "Not an effectabi.evidence.v1 record." }); prev = r; return; }
    const v = verifyDocument(r);
    if (!v.valid) errors.push({ seq, reason: v.reason });
    if (r.signer?.key_id) keys.add(r.signer.key_id);
    if (opts.trustedKeyIds && r.signer && !opts.trustedKeyIds.includes(r.signer.key_id)) errors.push({ seq, reason: "Signed by untrusted key " + r.signer.key_id + "." });
    if (r.seq !== i + 1) errors.push({ seq, reason: "Expected seq " + (i + 1) + "." });
    const expected = prev ? evidenceSha256(prev) : null;
    if (r.prev_sha256 !== expected) errors.push({ seq, reason: "Broken hash chain: prev_sha256 does not match record " + i + "." });
    prev = r;
  });
  return { valid: errors.length === 0, count: records.length, head: prev ? evidenceSha256(prev) : null, errors, keys: [...keys] };
}
