<p align="center"><img src="apps/web/public/icon.svg" width="72" alt="EffectABI logo"></p>

<h1 align="center">EffectABI</h1>
<p align="center"><b>Portable side-effect contracts for AI agents and services.</b><br>Declare what every effectful operation can do. Decide allow / approve / deny before it runs. Prove what happened with signed evidence.</p>

<p align="center">
  <a href="https://github.com/zelfinberg-cloud/effectabi/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/zelfinberg-cloud/effectabi/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://github.com/zelfinberg-cloud/effectabi/actions/workflows/security.yml"><img alt="Security" src="https://github.com/zelfinberg-cloud/effectabi/actions/workflows/security.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-blue.svg"></a>
  <img alt="Node 22.13+" src="https://img.shields.io/badge/node-%E2%89%A522.13-339933.svg">
  <img alt="spec effectabi.contract.v1" src="https://img.shields.io/badge/spec-effectabi.contract.v1-f59e0b.svg">
</p>

![EffectABI decision simulator](artifacts/simulator.png)

An agent with a payments tool can refund $35, or $800 because the model added a zero. An agent with a database tool can delete one row or a tenant. Today the tool definition says nothing about which is which.

**EffectABI** is a small JSON contract that sits next to every effectful operation (charge a card, send an email, delete rows, call an API) and declares:

| Field | What it answers |
|---|---|
| `idempotency` | How is a retry recognised? (`key` template, `natural` hash of input, or `none`) |
| `reversibility` | Is it `reversible`, `compensatable` (and by which effect), or `irreversible`? |
| `preconditions` | What must be true about the input and context first? |
| `authorization` | Which scopes are required, and is approval `never`, `above_limit` or `always`? |
| `replay` | Is running it twice harmless? |
| `limits` | Blast radius (`single` / `tenant` / `global`), rate (`max_per_minute`) and caps: auto-run up to `approve_above`, hard stop at `max` |
| `evidence` | Which fields go into the signed evidence record (and which are hashed) |

Agents and runtimes read the contract to decide whether an action is **safe to auto-run, needs approval, or must be blocked**, and every execution emits a **signed, hash-chained evidence record**.

## Quickstart

```bash
npx effectabi init          # sample contracts, policy and agent plans (fictional "Harbor & Pine" shop)
npx effectabi lint          # flags the deliberately unsafe data.purge_tenant contract, exits 1
npx effectabi plan plans/billing-goodwill-batch.plan.json
npx effectabi export-mcp --out mcp-tools.json
npx effectabi sample-evidence --out evidence.json && npx effectabi verify evidence.json
```

> The npm packages (`effectabi`, `@effectabi/core`) are ready at 0.1.0 but not published yet. Until they are, clone and run `pnpm install && pnpm build`, then use `node packages/cli/dist/index.js`.

Wrap your own functions with the SDK:

```ts
import { createRuntime, DEFAULT_POLICY } from "@effectabi/core";
import refundContract from "./effects/payments.refund_charge.effect.json" with { type: "json" };

const rt = createRuntime({ policy: DEFAULT_POLICY, signingKey: process.env.EFFECTABI_KEY!, path: "effects.db" });

const refund = rt.define(refundContract, async (input) => {
  const r = await processor.refunds.create(input); // your code
  return { refund_id: r.id };
});

const out = await refund(
  { charge_id: "ch_7f3a", amount_cents: 3500, reason: "late_delivery" },
  { agent: { id: "support-agent", scopes: ["payments:refund"] }, context: { order: { status: "late" } } }
);
// out.status: "executed" | "replayed" | "needs_approval" | "denied" | "in_flight" | "failed"
// out.evidence: signed effectabi.evidence.v1 record
// re-run with { approvedBy: "alice" } after a human approves a "needs_approval" result
```

Gate pull requests with the GitHub Action:

```yaml
- uses: zelfinberg-cloud/effectabi/packages/action@v0.1.0
  with:
    paths: effects        # scans for *.effect.json
    strict: "false"       # "true" also fails on warnings
```

## How it works

1. **Declare.** One `*.effect.json` per operation, validated against [`effectabi.contract.v1`](packages/core/src/schema.ts) (also shipped as a JSON Schema: `effectabi schema`).
2. **Lint.** Errors block merges: irreversible with approval `never` (EA002), compensatable without a compensation (EA003), key idempotency without a template (EA004), no scopes (EA005), global blast radius without mandatory approval (EA006), duplicates (EA007), dangling compensation (EA008). Warnings cover missing caps, rate limits and evidence.
3. **Decide.** `decide(contract, request, agent, policy)` is pure and deterministic. Deny rules (unknown effect, policy deny lists, unsafe contract, missing scope, failed precondition, cap exceeded, rate limited) win over approval rules (approval `always`, above threshold, unbounded irreversible, blast radius, kind, not replay-safe), which win over allow. Every decision comes with human-readable reasons.
4. **Execute.** The reference runtime claims the idempotency key in `node:sqlite` before calling your function, stores the result, and returns it on replay without re-running. Failures release the key so a retry can run. Compensation handlers run at most once.
5. **Prove.** Each attempt (executed, replayed, blocked, pending approval, failed, compensated) appends an `effectabi.evidence.v1` record: RFC 8785 canonical JSON, SHA-256 linked to the previous record, signed with Ed25519. `effectabi verify` (or the web verifier) detects edits, deletions, reordering and untrusted keys.
6. **Expose to MCP.** `effectabi export-mcp` derives MCP tool definitions with `destructiveHint`, `idempotentHint`, `openWorldHint` and a plain-language risk summary in the description, plus the contract hash in `_meta`.

## Packages

| Path | Package | Status |
|---|---|---|
| `packages/core` | `@effectabi/core`: schema, linter, policy engine, runtime, evidence, MCP export | npm-ready 0.1.0 (not published) |
| `packages/cli` | `effectabi`: `init`, `lint`, `plan`, `verify`, `export-mcp`, `schema`, `sample-evidence` | npm-ready 0.1.0 (not published) |
| `packages/action` | GitHub Action (bundled `dist/` committed) | usable via `zelfinberg-cloud/effectabi/packages/action@v0.1.0` |
| `apps/web` | Self-hosted registry, policy editor, decision simulator, evidence log, verifier, billing | private |

## Web app

```bash
pnpm install && pnpm build
pnpm start            # http://localhost:3500 (seeds the fictional sample on first boot)
```

| Registry | Contract detail |
|---|---|
| ![Registry](artifacts/registry.png) | ![Contract](artifacts/contract.png) |
| **Policy editor** | **Evidence log** |
| ![Policy](artifacts/policy.png) | ![Evidence](artifacts/evidence.png) |
| **Verify** | **Landing** |
| ![Verify](artifacts/verify.png) | ![Landing](artifacts/landing.png) |

Environment: `DATABASE_URL` (default `file:./.data/effectabi.db`), `EFFECTABI_ADMIN_TOKEN` (require a bearer token for policy writes; otherwise same-origin only), `EFFECTABI_DEMO=false` (skip the sample seed), `PADDLE_API_KEY`, `PADDLE_WEBHOOK_SECRET`, `PADDLE_PRICE_PRO|TEAM|SCALE`. Checkout returns **503** until Paddle is configured. Pages ship a per-request CSP nonce, no third-party origins and `frame-ancestors 'none'`.

The demo video (`effectabi-demo.mp4`, 41 s) is attached to the [v0.1.0 release](https://github.com/zelfinberg-cloud/effectabi/releases/tag/v0.1.0). Record it again with `node apps/web/record-demo.mjs` against a fresh `pnpm start`, then `ffmpeg -i artifacts/.rec/*.webm -c:v libx264 -pix_fmt yuv420p -movflags +faststart effectabi-demo.mp4`.

## Honest limitations

- **No exactly-once guarantee.** The idempotency store gives at-most-once execution per key within one runtime and database. If the process dies after the external system acted but before the result is stored, a retry can act again. Pass the same key to providers that support idempotency keys, and treat EffectABI as the declaration and decision layer, not a distributed transaction manager.
- **You could add this to your existing runtime.** The spec is intentionally small, and a team could re-implement the decision rules in an afternoon. The value is a shared, lintable format that agents, MCP servers, CI and auditors all read the same way, not a secret algorithm.
- **Contracts are claims.** Lint catches unsafe declarations, not untrue ones. A contract that says `reversible` is only as true as the code behind it.
- **Rate limits are per runtime.** `max_per_minute` counts calls in the local SQLite store; multiple replicas need a shared store.
- **The sample uses a public demo key.** Anyone can sign with it, so it proves integrity, not identity. Use your own key and pin it with `verify --trust`.
- **All demo data is fictional.** Harbor & Pine, its agents, customers, charges and emails are simulated; nothing calls a real service.

## Develop

```bash
pnpm install
pnpm build && pnpm typecheck && pnpm test   # unit + integration tests
pnpm test:e2e                                # Playwright, also writes retina screenshots to artifacts/
bash scripts/demo-cli.sh                     # CLI walkthrough
pnpm audit                                   # 0 known vulnerabilities at release
```

## License

[Apache-2.0](LICENSE) © Zelfinberg Studios
