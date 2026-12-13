# @effectabi/core

Portable side-effect contracts for AI agents and services: the `effectabi.contract.v1` schema and validator, linter, allow / approve / deny policy engine, `defineEffect()` / `createRuntime()` with a `node:sqlite` idempotency store and compensation registry, signed hash-chained evidence (RFC 8785 + SHA-256 + Ed25519) and MCP tool annotations.

Requires Node 22.13+ (uses `node:sqlite`). See the [main README](https://github.com/zelfinberg-cloud/effectabi#readme) for usage and honest limitations (no exactly-once guarantee).

The JSON Schema ships at `@effectabi/core/schema.json`.

Apache-2.0
