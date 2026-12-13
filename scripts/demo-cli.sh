#!/usr/bin/env bash
# End-to-end CLI walkthrough on the fictional Harbor & Pine sample. Deterministic, offline.
set -euo pipefail
CLI="node $(cd "$(dirname "$0")/.." && pwd)/packages/cli/dist/index.js"
DIR="$(mktemp -d)"
cd "$DIR"
echo "== init"; $CLI init
echo "== lint (the unsafe sample must fail)"
if $CLI lint; then echo "expected lint to fail"; exit 1; fi
rm effects/data.purge_tenant.effect.json
echo "== lint (safe contracts, strict)"; $CLI lint --strict
echo "== plan"; $CLI plan plans/billing-goodwill-batch.plan.json
if $CLI plan plans/billing-goodwill-batch.plan.json --fail-on deny >/dev/null; then echo "expected --fail-on deny to fail"; exit 1; fi
echo "== export-mcp"; $CLI export-mcp --out mcp-tools.json
echo "== sample evidence + verify"; $CLI sample-evidence --out evidence.json; $CLI verify evidence.json
node -e 'const fs=require("fs");const c=JSON.parse(fs.readFileSync("evidence.json"));c[6].outcome="executed";fs.writeFileSync("tampered.json",JSON.stringify(c))'
if $CLI verify tampered.json; then echo "expected tampered chain to fail"; exit 1; fi
echo "CLI demo OK"
