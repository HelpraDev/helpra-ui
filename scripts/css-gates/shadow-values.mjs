import { decodeCssEscapes, splitTopLevelCommas } from "./syntax.mjs";

const EXACT_VAR_RE = /^([a-zA-Z]+)\(\s*(--[a-zA-Z0-9_-]+)\s*\)$/;
const CANONICAL_FOCUS_RING_RE =
  /^(?:0(?:px)?)\s+(?:0(?:px)?)\s+(?:0(?:px)?)\s+1px\s+([a-zA-Z]+)\(\s*(--[a-zA-Z0-9_-]+)\s*\)$/;

function isCanonicalLiftLayer(rawLayer) {
  const decoded = decodeCssEscapes(rawLayer).trim();
  const m = EXACT_VAR_RE.exec(decoded);
  return m !== null && m[1].toLowerCase() === "var" && m[2] === "--shadow-lift";
}

export function isCanonicalFocusRingLayer(rawLayer, focusToken = "--focus-ring") {
  const decoded = decodeCssEscapes(rawLayer).trim().replace(/\s+/g, " ");
  const m = CANONICAL_FOCUS_RING_RE.exec(decoded);
  return m !== null && m[1].toLowerCase() === "var" && m[2] === focusToken;
}

/**
 * Strict canonical whitelist for `box-shadow` values on buttons and selection controls:
 * - `"lift"`: strictly `var(--shadow-lift)`
 * - `"lift+focus-ring"`: lift and a 1px ring using the designated focus color (either layer order)
 * - `"none"`: strictly `none` (permitted ONLY on `:disabled`)
 * - `"invalid"`: anything else (including extra/malformed layers, `color-mix`, `unset`, fallbacks, etc.)
 */
function classifyCanonicalControlShadow(cleanVal, focusToken) {
  const layers = splitTopLevelCommas(cleanVal, { preserveEmpty: true }).map((s) => s.trim());
  if (layers.length === 0 || layers.some((layer) => !layer)) {
    return "invalid";
  }

  if (layers.length === 1) {
    if (isCanonicalLiftLayer(layers[0])) return "lift";
    if (decodeCssEscapes(layers[0]).trim().toLowerCase() === "none") return "none";
    return "invalid";
  }

  if (layers.length === 2) {
    const [a, b] = layers;
    if (
      (isCanonicalLiftLayer(a) && isCanonicalFocusRingLayer(b, focusToken)) ||
      (isCanonicalFocusRingLayer(a, focusToken) && isCanonicalLiftLayer(b))
    ) {
      return "lift+focus-ring";
    }
  }

  return "invalid";
}

/**
 * Inspects all `box-shadow` / `all` declarations in a single rule body, returning the winning
 * declaration and flagging whether ANY of them used `!important`.
 */
export function resolveControlShadowDeclarations(decls, focusToken = "--focus-ring") {
  let winnerNormal = null;
  let winnerImportant = null;
  let hasImportant = false;

  for (const decl of decls) {
    const prop = decodeCssEscapes(decl.prop).toLowerCase();
    if (prop !== "box-shadow" && prop !== "all") continue;
    const entry = { cleanVal: decl.cleanVal, important: decl.important, prop };
    if (decl.important) {
      hasImportant = true;
      winnerImportant = entry;
    } else {
      winnerNormal = entry;
    }
  }

  const effective = winnerImportant ?? winnerNormal;
  return {
    effective,
    hasImportant,
    kind: effective?.prop === "box-shadow" ? classifyCanonicalControlShadow(effective.cleanVal, focusToken) : null
  };
}
