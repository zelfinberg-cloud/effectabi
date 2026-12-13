// Writes the JSON Schema shipped in the package (schema/effect-contract.v1.schema.json) from the compiled source of truth.
import { mkdirSync, writeFileSync } from "node:fs";
import { CONTRACT_JSON_SCHEMA } from "../dist/index.js";
mkdirSync(new URL("../schema/", import.meta.url), { recursive: true });
writeFileSync(new URL("../schema/effect-contract.v1.schema.json", import.meta.url), JSON.stringify(CONTRACT_JSON_SCHEMA, null, 2) + "\n");
