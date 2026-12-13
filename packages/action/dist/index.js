import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);

// src/run.ts
import { appendFileSync, existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

// ../core/dist/util.js
function isObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

// ../core/dist/schema.js
var KINDS = ["payment", "message", "data", "infra", "api", "identity", "file"];
var OPS = ["eq", "neq", "lt", "lte", "gt", "gte", "in", "exists"];
var ID = "^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$";
var PATH = "^(input|context)(\\.[A-Za-z0-9_]+)+$";
var CONTRACT_JSON_SCHEMA = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: "https://github.com/zelfinberg-cloud/effectabi/schema/effect-contract.v1.json",
  title: "EffectABI effect contract v1",
  type: "object",
  additionalProperties: false,
  required: ["schema", "id", "version", "title", "description", "kind", "target", "idempotency", "reversibility", "preconditions", "authorization", "replay", "limits", "evidence"],
  properties: {
    schema: { const: "effectabi.contract.v1" },
    id: { type: "string", pattern: ID, maxLength: 120 },
    version: { type: "string", pattern: "^\\d+\\.\\d+\\.\\d+$" },
    title: { type: "string", minLength: 1, maxLength: 120 },
    description: { type: "string", maxLength: 2e3 },
    kind: { enum: [...KINDS] },
    target: { type: "object", additionalProperties: false, required: ["system", "operation"], properties: { system: { type: "string", minLength: 1 }, operation: { type: "string", minLength: 1 } } },
    idempotency: { type: "object", additionalProperties: false, required: ["strategy"], properties: { strategy: { enum: ["key", "natural", "none"] }, key_template: { type: "string" }, ttl_seconds: { type: "integer", minimum: 1 } } },
    reversibility: { type: "object", additionalProperties: false, required: ["class"], properties: { class: { enum: ["reversible", "compensatable", "irreversible"] }, compensation: { type: "string", pattern: ID }, window_seconds: { type: "integer", minimum: 1 } } },
    preconditions: { type: "array", items: { type: "object", additionalProperties: false, required: ["id", "description", "path", "op"], properties: { id: { type: "string" }, description: { type: "string" }, path: { type: "string", pattern: PATH }, op: { enum: [...OPS] }, value: {} } } },
    authorization: { type: "object", additionalProperties: false, required: ["scopes", "approval"], properties: { scopes: { type: "array", items: { type: "string", minLength: 1 } }, approval: { enum: ["never", "above_limit", "always"] } } },
    replay: { type: "object", additionalProperties: false, required: ["safe"], properties: { safe: { type: "boolean" }, notes: { type: "string" } } },
    limits: { type: "object", additionalProperties: false, required: ["blast_radius", "caps"], properties: { blast_radius: { enum: ["single", "tenant", "global"] }, max_per_minute: { type: "integer", minimum: 1 }, caps: { type: "array", items: { type: "object", additionalProperties: false, required: ["path", "label", "max"], properties: { path: { type: "string", pattern: PATH }, label: { type: "string" }, unit: { type: "string" }, approve_above: { type: "number" }, max: { type: "number" } } } } } },
    evidence: { type: "object", additionalProperties: false, required: ["fields"], properties: { fields: { type: "array", items: { type: "string", pattern: "^(input|context|result)(\\.[A-Za-z0-9_]+)+$" } }, redact: { type: "array", items: { type: "string" } } } },
    input_schema: { type: "object" }
  }
};
var str = (opts = {}) => (v, p, e) => {
  if (typeof v !== "string")
    return void e.push({ path: p, message: "must be a string" });
  if (opts.min !== void 0 && v.length < opts.min)
    e.push({ path: p, message: "must not be empty" });
  if (opts.max !== void 0 && v.length > opts.max)
    e.push({ path: p, message: "must be at most " + opts.max + " characters" });
  if (opts.pattern && !new RegExp(opts.pattern).test(v))
    e.push({ path: p, message: "must match " + opts.pattern });
};
var oneOf = (vals) => (v, p, e) => {
  if (!vals.includes(v))
    e.push({ path: p, message: "must be one of " + vals.join(", ") });
};
var bool = (v, p, e) => {
  if (typeof v !== "boolean")
    e.push({ path: p, message: "must be a boolean" });
};
var num = (int = false, min) => (v, p, e) => {
  if (typeof v !== "number" || !Number.isFinite(v) || int && !Number.isInteger(v))
    return void e.push({ path: p, message: int ? "must be an integer" : "must be a number" });
  if (min !== void 0 && v < min)
    e.push({ path: p, message: "must be >= " + min });
};
var arr = (item) => (v, p, e) => {
  if (!Array.isArray(v))
    return void e.push({ path: p, message: "must be an array" });
  v.forEach((x, i) => item(x, p + "/" + i, e));
};
var any = () => {
};
var obj = (req, opt = {}) => (v, p, e) => {
  if (!isObject(v))
    return void e.push({ path: p, message: "must be an object" });
  for (const [k, c] of Object.entries(req)) {
    if (!(k in v))
      e.push({ path: p + "/" + k, message: "is required" });
    else
      c(v[k], p + "/" + k, e);
  }
  for (const k of Object.keys(v)) {
    if (k in req)
      continue;
    if (k in opt)
      opt[k](v[k], p + "/" + k, e);
    else
      e.push({ path: p + "/" + k, message: "is not allowed" });
  }
};
var contractCheck = obj({
  schema: oneOf(["effectabi.contract.v1"]),
  id: str({ pattern: ID, max: 120 }),
  version: str({ pattern: "^\\d+\\.\\d+\\.\\d+$" }),
  title: str({ min: 1, max: 120 }),
  description: str({ max: 2e3 }),
  kind: oneOf(KINDS),
  target: obj({ system: str({ min: 1 }), operation: str({ min: 1 }) }),
  idempotency: obj({ strategy: oneOf(["key", "natural", "none"]) }, { key_template: str(), ttl_seconds: num(true, 1) }),
  reversibility: obj({ class: oneOf(["reversible", "compensatable", "irreversible"]) }, { compensation: str({ pattern: ID }), window_seconds: num(true, 1) }),
  preconditions: arr(obj({ id: str({ min: 1 }), description: str(), path: str({ pattern: PATH }), op: oneOf(OPS) }, { value: any })),
  authorization: obj({ scopes: arr(str({ min: 1 })), approval: oneOf(["never", "above_limit", "always"]) }),
  replay: obj({ safe: bool }, { notes: str() }),
  limits: obj({ blast_radius: oneOf(["single", "tenant", "global"]), caps: arr(obj({ path: str({ pattern: PATH }), label: str(), max: num() }, { unit: str(), approve_above: num() })) }, { max_per_minute: num(true, 1) }),
  evidence: obj({ fields: arr(str({ pattern: "^(input|context|result)(\\.[A-Za-z0-9_]+)+$" })) }, { redact: arr(str()) })
}, { input_schema: (v, p, e) => {
  if (!isObject(v))
    e.push({ path: p, message: "must be an object" });
} });
function validateContract(v) {
  const errors = [];
  contractCheck(v, "", errors);
  return errors.length ? { valid: false, errors } : { valid: true, contract: v };
}
var policyCheck = obj({
  schema: oneOf(["effectabi.policy.v1"]),
  name: str({ min: 1, max: 80 }),
  irreversible: oneOf(["always", "unless_bounded"]),
  require_idempotency: bool,
  approval_blast_radius: arr(oneOf(["single", "tenant", "global"])),
  approval_kinds: arr(oneOf(KINDS)),
  deny_effects: arr(str({ min: 1, max: 120 })),
  deny_kinds: arr(oneOf(KINDS)),
  deny_lint_errors: bool
});
var planCheck = obj({
  schema: oneOf(["effectabi.plan.v1"]),
  id: str({ min: 1 }),
  title: str({ min: 1 }),
  agent: obj({ id: str({ min: 1 }), scopes: arr(str({ min: 1 })) }),
  context: (v, p, e) => {
    if (!isObject(v))
      e.push({ path: p, message: "must be an object" });
  },
  steps: arr(obj({ effect: str({ min: 1 }), input: (v, p, e) => {
    if (!isObject(v))
      e.push({ path: p, message: "must be an object" });
  } }, { note: str() }))
});

// ../core/dist/lint.js
var LINT_RULES = {
  "EA001": { severity: "error", title: "Contract does not match effectabi.contract.v1" },
  "EA002": { severity: "error", title: "Irreversible effect can run without any approval" },
  "EA003": { severity: "error", title: "Compensatable effect names no compensation action" },
  "EA004": { severity: "error", title: "Key idempotency without a key_template" },
  "EA005": { severity: "error", title: "Effect requires no authorization scope" },
  "EA006": { severity: "error", title: "Global blast radius without mandatory approval" },
  "EA007": { severity: "error", title: "Duplicate effect id" },
  "EA008": { severity: "error", title: "Compensation refers to an unknown effect" },
  "EA101": { severity: "warning", title: "Claims replay safety without idempotency" },
  "EA102": { severity: "warning", title: "Money or messaging effect without caps" },
  "EA103": { severity: "warning", title: "No evidence fields declared" },
  "EA104": { severity: "warning", title: "above_limit approval but no cap sets approve_above" },
  "EA105": { severity: "warning", title: "No rate limit (max_per_minute)" }
};
function f(rule, effect, message, path) {
  return { rule, severity: LINT_RULES[rule].severity, effect, message, ...path ? { path } : {} };
}
function lintContract(c, known) {
  const out = [];
  const r = c.reversibility.class;
  if (r === "irreversible" && c.authorization.approval === "never")
    out.push(f("EA002", c.id, 'Irreversible effect with approval "never": an agent could run it unattended with no way back. Use "always" or "above_limit" with caps.', "/authorization/approval"));
  if (r === "compensatable" && !c.reversibility.compensation)
    out.push(f("EA003", c.id, "Declare reversibility.compensation (the effect id that undoes this one).", "/reversibility/compensation"));
  if (c.idempotency.strategy === "key" && !c.idempotency.key_template)
    out.push(f("EA004", c.id, 'Strategy "key" needs idempotency.key_template, e.g. "{input.order_id}".', "/idempotency/key_template"));
  if (!c.authorization.scopes.length)
    out.push(f("EA005", c.id, "Any caller could run this effect. Declare at least one scope.", "/authorization/scopes"));
  if (c.limits.blast_radius === "global" && c.authorization.approval !== "always")
    out.push(f("EA006", c.id, 'Effects that touch every tenant must require approval "always".', "/limits/blast_radius"));
  if (known && c.reversibility.compensation && !known.has(c.reversibility.compensation))
    out.push(f("EA008", c.id, "Compensation " + c.reversibility.compensation + " is not defined in this registry.", "/reversibility/compensation"));
  if (c.replay.safe && c.idempotency.strategy === "none")
    out.push(f("EA101", c.id, "replay.safe is true but there is no idempotency strategy; make sure the target itself deduplicates.", "/replay/safe"));
  if ((c.kind === "payment" || c.kind === "message") && !c.limits.caps.length)
    out.push(f("EA102", c.id, "Add a cap (amount or recipients) so one call cannot do unbounded damage.", "/limits/caps"));
  if (!c.evidence.fields.length)
    out.push(f("EA103", c.id, "Evidence records will only contain hashes. Declare fields such as input.order_id.", "/evidence/fields"));
  if (c.authorization.approval === "above_limit" && !c.limits.caps.some((x) => x.approve_above !== void 0))
    out.push(f("EA104", c.id, 'approval "above_limit" has no threshold; set approve_above on a cap.', "/limits/caps"));
  if (!c.limits.max_per_minute && r !== "reversible")
    out.push(f("EA105", c.id, "Set limits.max_per_minute to bound runaway loops.", "/limits/max_per_minute"));
  return out;
}
function lintAll(docs) {
  const findings = [];
  const contracts = [];
  for (const d of docs) {
    const v = validateContract(d.value);
    if (!v.valid) {
      const id = typeof d.value?.id === "string" ? d.value.id : d.source;
      for (const e of v.errors.slice(0, 20))
        findings.push(f("EA001", id, (e.path || "/") + " " + e.message + " (" + d.source + ")", e.path));
    } else
      contracts.push(v.contract);
  }
  const seen = /* @__PURE__ */ new Set();
  for (const c of contracts) {
    if (seen.has(c.id))
      findings.push(f("EA007", c.id, "Defined more than once."));
    seen.add(c.id);
  }
  for (const c of contracts)
    findings.push(...lintContract(c, seen));
  return { findings, errors: findings.filter((x) => x.severity === "error").length, warnings: findings.filter((x) => x.severity === "warning").length, contracts };
}

// ../core/dist/crypto/errors.js
var EabiError = class extends Error {
  code;
  constructor(code, message) {
    super(message);
    this.name = "EabiError";
    this.code = code;
  }
};

// ../core/dist/crypto/encoding.js
var B64URL_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
var B64URL_LOOKUP = new Map([...B64URL_ALPHABET].map((c, i) => [c, i]));
function utf8Encode(text) {
  return new TextEncoder().encode(text);
}
function utf8DecodeStrict(bytes) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new EabiError("INVALID_UTF8", "Input is not valid UTF-8.");
  }
}

// ../core/dist/crypto/jcs.js
var DEFAULT_JSON_LIMITS = {
  maxBytes: 2 * 1024 * 1024,
  maxDepth: 32,
  maxArrayLength: 1e4,
  maxStringLength: 1e6
};
var OPENAPI_JSON_LIMITS = {
  maxBytes: 20 * 1024 * 1024,
  maxDepth: 128,
  maxArrayLength: 1e5,
  maxStringLength: 5e6
};
function hasLoneSurrogate(s) {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 55296 && c <= 56319) {
      const n = s.charCodeAt(i + 1);
      if (!(n >= 56320 && n <= 57343))
        return true;
      i++;
    } else if (c >= 56320 && c <= 57343) {
      return true;
    }
  }
  return false;
}
function parseStrictJson(input, limits = {}) {
  const lim = { ...DEFAULT_JSON_LIMITS, ...limits };
  let text;
  if (typeof input === "string") {
    if (utf8Encode(input).length > lim.maxBytes)
      throw new EabiError("JSON_TOO_LARGE", `JSON exceeds ${lim.maxBytes} bytes.`);
    text = input;
  } else {
    if (input.length > lim.maxBytes)
      throw new EabiError("JSON_TOO_LARGE", `JSON exceeds ${lim.maxBytes} bytes.`);
    text = utf8DecodeStrict(input);
  }
  if (text.charCodeAt(0) === 65279)
    text = text.slice(1);
  let pos = 0;
  const fail = (msg) => {
    throw new EabiError("MALFORMED_JSON", `${msg} at position ${pos}.`);
  };
  const ws = () => {
    while (pos < text.length) {
      const c = text.charCodeAt(pos);
      if (c === 32 || c === 10 || c === 13 || c === 9)
        pos++;
      else
        break;
    }
  };
  const parseString = () => {
    pos++;
    let out = "";
    let start = pos;
    while (true) {
      if (pos >= text.length)
        fail("Unterminated string");
      const c = text.charCodeAt(pos);
      if (c === 34) {
        out += text.slice(start, pos);
        pos++;
        break;
      }
      if (c < 32)
        fail("Unescaped control character in string");
      if (c === 92) {
        out += text.slice(start, pos);
        const e = text[pos + 1];
        pos += 2;
        switch (e) {
          case '"':
            out += '"';
            break;
          case "\\":
            out += "\\";
            break;
          case "/":
            out += "/";
            break;
          case "b":
            out += "\b";
            break;
          case "f":
            out += "\f";
            break;
          case "n":
            out += "\n";
            break;
          case "r":
            out += "\r";
            break;
          case "t":
            out += "	";
            break;
          case "u": {
            const hex = text.slice(pos, pos + 4);
            if (!/^[0-9a-fA-F]{4}$/.test(hex))
              fail("Invalid unicode escape");
            out += String.fromCharCode(parseInt(hex, 16));
            pos += 4;
            break;
          }
          default:
            fail("Invalid escape sequence");
        }
        start = pos;
      } else {
        pos++;
      }
      if (out.length + (pos - start) > lim.maxStringLength) {
        throw new EabiError("JSON_STRING_TOO_LONG", `String exceeds ${lim.maxStringLength} characters.`);
      }
    }
    if (hasLoneSurrogate(out))
      throw new EabiError("INVALID_UNICODE", "Strings must not contain lone surrogates.");
    return out;
  };
  const parseNumber = () => {
    const m = /^-?(?:0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(pos, pos + 400));
    if (!m)
      fail("Invalid number");
    const lit = m[0];
    pos += lit.length;
    const n = Number(lit);
    if (!Number.isFinite(n))
      throw new EabiError("INVALID_NUMBER", "Number is outside the IEEE-754 double range.");
    if (!m[1] && !m[2] && !Number.isSafeInteger(n)) {
      throw new EabiError("UNSUPPORTED_NUMBER_PRECISION", "Integer exceeds the IEEE-754 safe integer range and would lose precision.");
    }
    return n;
  };
  const parseValue = (depth) => {
    if (depth > lim.maxDepth)
      throw new EabiError("JSON_TOO_DEEP", `JSON nesting exceeds ${lim.maxDepth} levels.`);
    ws();
    const c = text[pos];
    if (c === "{") {
      pos++;
      const obj2 = /* @__PURE__ */ Object.create(null);
      const seen = /* @__PURE__ */ new Set();
      ws();
      if (text[pos] === "}") {
        pos++;
        return Object.assign({}, obj2);
      }
      while (true) {
        ws();
        if (text[pos] !== '"')
          fail("Expected string key");
        const key = parseString();
        if (seen.has(key))
          throw new EabiError("DUPLICATE_KEY", `Duplicate object key "${key}".`);
        seen.add(key);
        ws();
        if (text[pos] !== ":")
          fail("Expected ':'");
        pos++;
        obj2[key] = parseValue(depth + 1);
        ws();
        if (text[pos] === ",") {
          pos++;
          continue;
        }
        if (text[pos] === "}") {
          pos++;
          break;
        }
        fail("Expected ',' or '}'");
      }
      const plain = {};
      for (const k of Object.keys(obj2)) {
        Object.defineProperty(plain, k, { value: obj2[k], enumerable: true, writable: true, configurable: true });
      }
      return plain;
    }
    if (c === "[") {
      pos++;
      const arr2 = [];
      ws();
      if (text[pos] === "]") {
        pos++;
        return arr2;
      }
      while (true) {
        arr2.push(parseValue(depth + 1));
        if (arr2.length > lim.maxArrayLength)
          throw new EabiError("JSON_ARRAY_TOO_LARGE", `Array exceeds ${lim.maxArrayLength} elements.`);
        ws();
        if (text[pos] === ",") {
          pos++;
          continue;
        }
        if (text[pos] === "]") {
          pos++;
          break;
        }
        fail("Expected ',' or ']'");
      }
      return arr2;
    }
    if (c === '"')
      return parseString();
    if (c === "t" && text.startsWith("true", pos)) {
      pos += 4;
      return true;
    }
    if (c === "f" && text.startsWith("false", pos)) {
      pos += 5;
      return false;
    }
    if (c === "n" && text.startsWith("null", pos)) {
      pos += 4;
      return null;
    }
    if (c === "-" || c !== void 0 && c >= "0" && c <= "9")
      return parseNumber();
    return fail("Unexpected token");
  };
  const value = parseValue(0);
  ws();
  if (pos !== text.length)
    fail("Unexpected trailing content");
  return value;
}

// src/run.ts
function readInputs(env = process.env) {
  const get = (n, d) => (env["INPUT_" + n.toUpperCase()] ?? d).trim() || d;
  return { paths: get("paths", ".").split(/[\n,]/).map((s) => s.trim()).filter(Boolean), strict: get("strict", "false") === "true", failOnErrors: get("fail-on-errors", "true") !== "false", workspace: env.GITHUB_WORKSPACE ?? process.cwd() };
}
function walk(p, out) {
  if (statSync(p).isFile()) {
    out.push(p);
    return;
  }
  for (const e of readdirSync(p).sort()) {
    if (e === "node_modules" || e.startsWith(".")) continue;
    const full = join(p, e);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (e.endsWith(".effect.json")) out.push(full);
  }
}
function lintPaths(inputs) {
  const files = [];
  for (const p of inputs.paths) {
    const abs = resolve(inputs.workspace, p);
    if (!existsSync(abs)) throw new Error("Path not found: " + p);
    walk(abs, files);
  }
  const sourceOf = /* @__PURE__ */ new Map();
  const docs = files.map((f2) => {
    const source = relative(inputs.workspace, f2) || f2;
    let value;
    try {
      value = parseStrictJson(readFileSync(f2), { maxBytes: 4 * 1024 * 1024 });
    } catch (e) {
      value = { __parse_error: e.message };
    }
    const id = value?.id;
    sourceOf.set(typeof id === "string" ? id : source, source);
    return { source, value };
  });
  return { report: lintAll(docs), files: files.map((f2) => relative(inputs.workspace, f2)), sourceOf };
}
var esc = (s) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");
function summaryMarkdown(report, files) {
  const head = "## " + (report.errors ? "\u274C" : "\u2705") + " EffectABI contract lint\n\n" + files.length + " contract file(s) \xB7 **" + report.errors + "** error(s) \xB7 **" + report.warnings + "** warning(s)\n\n";
  if (!report.findings.length) return head + "Every effect declares idempotency, reversibility, authorization, limits and evidence.\n";
  return head + "| Severity | Rule | Effect | Finding |\n|---|---|---|---|\n" + report.findings.map((f2) => "| " + f2.severity + " | " + f2.rule + " | `" + f2.effect + "` | " + esc(LINT_RULES[f2.rule].title + ". " + f2.message) + " |").join("\n") + "\n";
}
function run(env = process.env, log = (s) => console.log(s)) {
  const inputs = readInputs(env);
  const { report, files, sourceOf } = lintPaths(inputs);
  for (const f2 of report.findings) log("::" + (f2.severity === "error" ? "error" : "warning") + " file=" + (sourceOf.get(f2.effect) ?? "") + ",title=EffectABI " + f2.rule + "::" + f2.effect + ": " + LINT_RULES[f2.rule].title + ". " + f2.message.replace(/\n/g, " "));
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, summaryMarkdown(report, files));
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, "contracts=" + files.length + "\nerrors=" + report.errors + "\nwarnings=" + report.warnings + "\n");
  const failed = inputs.failOnErrors && report.errors > 0 || inputs.strict && report.warnings > 0;
  return { report, failed };
}

// src/main.ts
try {
  const { report, failed } = run();
  console.log("EffectABI: " + report.contracts.length + " valid contract(s), " + report.errors + " error(s), " + report.warnings + " warning(s).");
  if (failed) {
    console.log("::error title=EffectABI::Unsafe or invalid side-effect contracts found.");
    process.exitCode = 1;
  }
} catch (e) {
  console.log("::error title=EffectABI::" + (e instanceof Error ? e.message : String(e)));
  process.exitCode = 1;
}
