// Bundles the action into one self-contained ESM file (dist/index.js) that is committed for GitHub to run.
import { build } from "esbuild";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
await build({ bundle: true, platform: "node", target: "node22", format: "esm", legalComments: "none", entryPoints: [join(root, "src", "main.ts")], outfile: join(root, "dist", "index.js"), banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" } });
console.log("action bundled to dist/index.js");
