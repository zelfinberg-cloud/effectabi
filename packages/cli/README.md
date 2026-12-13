# effectabi

CLI for EffectABI side-effect contracts.

```
effectabi init                       # sample contracts, policy, plans (fictional data)
effectabi lint [paths] [--strict]    # validate *.effect.json, flag dangerous effects (exit 1 on errors)
effectabi plan <plan.json>           # allow / approve / deny for an agent's intended actions
effectabi verify <evidence.json>     # verify a signed, hash-chained evidence log
effectabi export-mcp [--out file]    # MCP tool annotations derived from the contracts
effectabi schema                     # print the JSON Schema
```

See the [main README](https://github.com/zelfinberg-cloud/effectabi#readme). Apache-2.0
