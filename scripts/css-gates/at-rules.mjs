import { CSS_ESCAPE_PREFIX_RE, CSS_IDENT_PREFIX_RE, decodeCssEscapes, splitTopLevelCommas } from "./syntax.mjs";

const CSS_WIDE_LAYER_KEYWORDS = new Set(["initial", "inherit", "unset", "revert", "revert-layer"]);
const CONCRETE_MEDIA_TYPES = new Set(["all", "screen", "print", "speech"]);

/**
 * Collapses whitespace runs into a single space ONLY outside single- and double-quoted strings,
 * preserving exact whitespace inside attribute selector values like `[data-a="x  y"]` and
 * keeping CSS Syntax Level 3 escape sequences (including a hex escape's trailing terminator space) atomic.
 */
export function collapseWhitespaceOutsideQuotes(input) {
  let out = "";
  let quote = "";
  let pendingSpace = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (quote) {
      if (ch === "\\" && i + 1 < input.length) {
        out += ch + input[i + 1];
        i += 1;
        continue;
      }
      if (ch === quote) quote = "";
      out += ch;
      continue;
    }
    if (ch === "\\") {
      if (pendingSpace && out.length > 0) out += " ";
      pendingSpace = false;
      const escMatch = CSS_ESCAPE_PREFIX_RE.exec(input.slice(i));
      if (escMatch) {
        out += escMatch[0];
        i += escMatch[0].length - 1;
      } else {
        out += ch;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      if (pendingSpace && out.length > 0) out += " ";
      pendingSpace = false;
      quote = ch;
      out += ch;
      continue;
    }
    if (/\s/.test(ch)) {
      pendingSpace = true;
      continue;
    }
    if (pendingSpace && out.length > 0) out += " ";
    pendingSpace = false;
    out += ch;
  }

  return out;
}

export function normalizeAtCondition(prelude) {
  const normalized = collapseWhitespaceOutsideQuotes(prelude);
  if (/^@supports\b/i.test(normalized)) {
    return normalized.replace(/^@supports\b/i, "@supports");
  }
  return normalized.replace(/^@(container|scope|document|starting-style)\b/i, (_m, kw) => `@${kw.toLowerCase()}`);
}

export function createLayerNode() {
  return { children: new Map(), order: new Map(), tainted: new Set() };
}

/**
 * Parses a `@layer` name into decoded hierarchical path segments per CSS Cascade Level 5 & CSS Syntax 3:
 * - Anonymous layers get a unique `Symbol("anon-layer")` that can never collide with author identifiers.
 * - Decodes CSS escapes on each ident segment so `l\6f w` resolves to `low`.
 * - Rejects CSS-wide reserved keywords (`initial`, `inherit`, `unset`, `revert`, `revert-layer`) or malformed syntax,
 *   returning `null` so the caller discards the invalid `@layer` statement or block.
 */
export function parseLayerSegments(rawName, prefix, { allowAnonymous = true } = {}) {
  const trimmed = rawName.trim();
  if (!trimmed) {
    return allowAnonymous ? [...prefix, Symbol("anon-layer")] : null;
  }
  const segments = [];
  let i = 0;
  const n = trimmed.length;
  while (i < n) {
    const m = CSS_IDENT_PREFIX_RE.exec(trimmed.slice(i));
    if (!m) return null;
    const decoded = decodeCssEscapes(m[0]);
    if (CSS_WIDE_LAYER_KEYWORDS.has(decoded.toLowerCase())) return null;
    segments.push(decoded);
    i += m[0].length;
    if (i < n) {
      if (trimmed[i] !== ".") return null;
      i += 1;
      if (i >= n) return null;
    }
  }
  return segments.length > 0 ? [...prefix, ...segments] : null;
}

export function registerLayerPath(rootNode, segments) {
  let node = rootNode;
  for (const seg of segments) {
    if (!node.order.has(seg)) {
      node.order.set(seg, node.order.size);
    }
    let child = node.children.get(seg);
    if (!child) {
      child = createLayerNode();
      node.children.set(seg, child);
    }
    node = child;
  }
}

/**
 * Marks any segment of a layer path appearing inside a conditional at-rule (`@media`/`@supports`/etc.)
 * as conditionally tainted IF it was not already unconditionally declared under its parent.
 */
export function markConditionalLayerPath(rootNode, segments) {
  let node = rootNode;
  for (const seg of segments) {
    if (!node.order.has(seg)) {
      node.tainted.add(seg);
    }
    let child = node.children.get(seg);
    if (!child) {
      child = createLayerNode();
      node.children.set(seg, child);
    }
    node = child;
  }
}

function splitTopLevelMediaAnd(queryBranch) {
  const parts = [];
  let start = 0;
  let parenDepth = 0;
  let quote = "";
  const n = queryBranch.length;

  for (let i = 0; i < n; i += 1) {
    const ch = queryBranch[i];
    if (quote) {
      if (ch === "\\") i += 1;
      else if (ch === quote) quote = "";
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "(") parenDepth += 1;
    else if (ch === ")") parenDepth = Math.max(0, parenDepth - 1);
    else if (parenDepth === 0 && /\s/.test(ch)) {
      const m = /^\s+(and|or)\s+/i.exec(queryBranch.slice(i));
      if (m) {
        // An OR branch cannot prove that any one of its conditions is mandatory.
        if (m[1].toLowerCase() === "or") return [queryBranch];
        const part = queryBranch.slice(start, i).trim();
        if (part) parts.push(part);
        i += m[0].length - 1;
        start = i + 1;
      }
    }
  }
  const tail = queryBranch.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

function combineMediaTypes(typeA, typeB) {
  if (typeA === "all") return typeB;
  if (typeB === "all") return typeA;
  if (typeA === typeB) return typeA;
  if (CONCRETE_MEDIA_TYPES.has(typeA) && CONCRETE_MEDIA_TYPES.has(typeB)) {
    return null;
  }
  return "opaque";
}

function parseSingleMediaBranch(rawBranch) {
  const normalized = collapseWhitespaceOutsideQuotes(decodeCssEscapes(rawBranch));
  const info = {
    hasForcedColors: false,
    hasNoPref: false,
    hasReduce: false,
    mediaType: "all",
    otherConditions: new Set()
  };

  if (!normalized) return info;

  // Negated media query (`not ...`) stays an opaque condition to stay conservatively sound
  if (/^not\s+/i.test(normalized)) {
    info.mediaType = "opaque";
    info.otherConditions.add(normalized.toLowerCase());
    return info;
  }

  const parts = splitTopLevelMediaAnd(normalized);
  parts.forEach((rawPart, idx) => {
    const part = rawPart.trim();
    if (!part) return;
    if (idx === 0) {
      const typeMatch = /^(?:only\s+)?([a-zA-Z][a-zA-Z0-9_-]*)$/i.exec(part);
      if (typeMatch) {
        const mediaType = typeMatch[1].toLowerCase();
        info.mediaType = CONCRETE_MEDIA_TYPES.has(mediaType) ? mediaType : mediaType;
        return;
      }
    }
    if (/^\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)$/i.test(part)) {
      info.hasReduce = true;
    } else if (/^\(\s*prefers-reduced-motion\s*:\s*no-preference\s*\)$/i.test(part)) {
      info.hasNoPref = true;
    } else if (/^\(\s*forced-colors\s*:\s*active\s*\)$/i.test(part)) {
      info.hasForcedColors = true;
      info.otherConditions.add(part.toLowerCase());
    } else {
      info.otherConditions.add(part.toLowerCase());
    }
  });
  return info;
}

/**
 * Analyzes an enclosing `@media` chain by splitting each `@media` query list on top-level commas
 * into OR-branches (preserving media types like `all`, `screen`, `print`) and computing their
 * Cartesian product across nested `@media` levels.
 */
export function analyzeMediaChain(mediaChain) {
  let branches = [
    {
      hasForcedColors: false,
      hasNoPref: false,
      hasReduce: false,
      mediaType: "all",
      otherConditions: new Set()
    }
  ];

  for (const rawPrelude of mediaChain) {
    const stripped = rawPrelude.replace(/^@media\b/i, "").trim();
    const rawBranches = splitTopLevelCommas(stripped);
    if (rawBranches.length === 0) continue;

    const nextBranches = [];
    for (const prev of branches) {
      for (const rawBranch of rawBranches) {
        const cur = parseSingleMediaBranch(rawBranch);
        const mergedType = combineMediaTypes(prev.mediaType, cur.mediaType);
        if (mergedType === null) continue;
        const mergedOther = new Set(prev.otherConditions);
        for (const cond of cur.otherConditions) mergedOther.add(cond);
        if (mergedType === "opaque") {
          if (prev.mediaType !== "all" && prev.mediaType !== "opaque") mergedOther.add(`media-type:${prev.mediaType}`);
          if (cur.mediaType !== "all" && cur.mediaType !== "opaque") mergedOther.add(`media-type:${cur.mediaType}`);
        }
        nextBranches.push({
          hasForcedColors: prev.hasForcedColors || cur.hasForcedColors,
          hasNoPref: prev.hasNoPref || cur.hasNoPref,
          hasReduce: prev.hasReduce || cur.hasReduce,
          mediaType: mergedType,
          otherConditions: mergedOther
        });
      }
    }
    branches = nextBranches;
  }

  const activeUnderReduceBranches = branches.filter((b) => !b.hasNoPref);
  const allBranchesNoPref = activeUnderReduceBranches.length === 0;
  const hasForcedColors = branches.length > 0 && branches.every((branch) => branch.hasForcedColors);

  return {
    activeUnderReduceBranches,
    allBranchesNoPref,
    branches,
    hasForcedColors
  };
}
