import type { JsonValue } from "./crypto/jcs.js";

/** Resolves a dotted path ("input.amount_cents", "context.order.status") against an object. */
export function getPath(root: unknown, path: string): JsonValue | undefined {
  let cur: unknown = root;
  for (const part of path.split(".")) {
    if (cur === null || typeof cur !== "object" || Array.isArray(cur)) return undefined;
    if (!Object.prototype.hasOwnProperty.call(cur, part)) return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur as JsonValue | undefined;
}

/** Minimal glob: "*" matches any run of characters (including dots). */
export function globMatch(pattern: string, value: string): boolean {
  const re = new RegExp("^" + pattern.split("*").map((s) => s.replace(/[.+?^$(){}|[\]\\]/g, "\\$&")).join(".*") + "$");
  return re.test(value);
}

/** Fills "{input.order_id}" style placeholders. Returns null when a placeholder is missing. */
export function renderTemplate(template: string, scope: unknown): string | null {
  let missing = false;
  const out = template.replace(/\{([a-zA-Z0-9_.]+)\}/g, (_, p: string) => {
    const v = getPath(scope, p);
    if (v === undefined || v === null || typeof v === "object") { missing = true; return ""; }
    return String(v);
  });
  return missing ? null : out;
}

export function isObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
