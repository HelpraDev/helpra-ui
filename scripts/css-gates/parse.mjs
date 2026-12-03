import fs from "node:fs";
import path from "node:path";
import {
  analyzeMediaChain,
  createLayerNode,
  markConditionalLayerPath,
  normalizeAtCondition,
  parseLayerSegments,
  registerLayerPath
} from "./at-rules.mjs";
import { parseStyleRuleBody } from "./nesting.mjs";
import { splitSelectorCombinators } from "./selectors.mjs";
import {
  CSS_ESCAPE_PREFIX_RE,
  CSS_IDENT_PREFIX_RE,
  decodeCssEscapes,
  isFullyTransparentFunc,
  parseImportantPriority,
  splitTopLevelCommas,
  stripCommentsAndDataUris
} from "./syntax.mjs";

export {
  CSS_ESCAPE_PREFIX_RE,
  CSS_IDENT_PREFIX_RE,
  analyzeMediaChain,
  decodeCssEscapes,
  isFullyTransparentFunc,
  parseImportantPriority,
  splitSelectorCombinators,
  splitTopLevelCommas,
  stripCommentsAndDataUris
};

export function walkCssFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkCssFiles(full));
    } else if (entry.isFile() && entry.name.endsWith(".css")) {
      results.push(full);
    }
  }
  return results.sort();
}

export function flattenCssImports(filePath, baseDir, seen = new Set()) {
  const absPath = path.resolve(filePath);
  if (seen.has(absPath)) return "";
  seen.add(absPath);

  const dir = path.dirname(absPath);
  const raw = fs.readFileSync(absPath, "utf8");
  return raw.replace(/@import\s+["']([^"']+)["']\s*;/g, (_match, specifier) => {
    const target = path.resolve(dir, specifier);
    const rel = path.relative(baseDir, target);
    return `/* --- ${rel} --- */\n${flattenCssImports(target, baseDir, seen)}`;
  });
}

/**
 * Recursive balanced-brace CSS block parser preserving each rule's full enclosing @media chain,
 * conditional at-rule chain (@supports/@container/@scope/@document), hierarchical CSS Cascade Level 5
 * @layer paths, and CSS Nesting Level 1 nested style/at-rules.
 */
export function parseCssRulesRecursive(
  css,
  state = { conditionChain: [], layerPath: [], mediaChain: [] },
  ctx = null
) {
  const isRootCall = ctx === null;
  const activeCtx = ctx ?? { keyframes: [], layerRoot: createLayerNode(), propertyRules: [] };
  const normalizedState = Array.isArray(state)
    ? { conditionChain: [], layerPath: [], mediaChain: state }
    : state;
  const isUnconditional = normalizedState.conditionChain.length === 0 && normalizedState.mediaChain.length === 0;
  const rules = [];
  let i = 0;
  const n = css.length;

  while (i < n) {
    while (i < n && /\s/.test(css[i])) i += 1;
    if (i >= n) break;

    const start = i;
    let bracePos = -1;
    let semiPos = -1;
    let quote = "";
    while (i < n) {
      const ch = css[i];
      if (quote) {
        if (ch === "\\") i += 2;
        else if (ch === quote) {
          quote = "";
          i += 1;
        } else {
          i += 1;
        }
        continue;
      }
      if (ch === "\\") {
        i += 2;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        i += 1;
        continue;
      }
      if (ch === "{") {
        bracePos = i;
        break;
      }
      if (ch === ";") {
        semiPos = i;
        break;
      }
      i += 1;
    }

    if (semiPos !== -1) {
      const stmt = css.slice(start, semiPos).trim();
      if (/^@layer\b/i.test(stmt)) {
        const namesRaw = stmt.replace(/^@layer\b/i, "").trim();
        const rawNames = splitTopLevelCommas(namesRaw, { preserveEmpty: true });
        const parsedPaths = [];
        let allValid = rawNames.length > 0;
        for (const rawName of rawNames) {
          const fullPath = parseLayerSegments(rawName, normalizedState.layerPath, { allowAnonymous: false });
          if (fullPath === null) {
            allValid = false;
            break;
          }
          parsedPaths.push(fullPath);
        }
        if (allValid) {
          for (const fullPath of parsedPaths) {
            if (isUnconditional) {
              registerLayerPath(activeCtx.layerRoot, fullPath);
            } else {
              markConditionalLayerPath(activeCtx.layerRoot, fullPath);
            }
          }
        }
      }
      i = semiPos + 1;
      continue;
    }
    if (bracePos === -1) break;

    const prelude = css.slice(start, bracePos).trim();
    let depth = 1;
    let j = bracePos + 1;
    let bodyQuote = "";
    while (j < n && depth > 0) {
      const ch = css[j];
      if (bodyQuote) {
        if (ch === "\\") {
          j += 2;
          continue;
        }
        if (ch === bodyQuote) bodyQuote = "";
        j += 1;
        continue;
      }
      if (ch === "\\") {
        j += 2;
        continue;
      }
      if (ch === '"' || ch === "'") {
        bodyQuote = ch;
        j += 1;
        continue;
      }
      if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
      j += 1;
    }
    const body = css.slice(bracePos + 1, j - 1);
    i = j;

    if (/^@media\b/i.test(prelude)) {
      rules.push(
        ...parseCssRulesRecursive(
          body,
          { ...normalizedState, mediaChain: [...normalizedState.mediaChain, prelude] },
          activeCtx
        )
      );
    } else if (/^@layer\b/i.test(prelude)) {
      const rawName = prelude.replace(/^@layer\b/i, "");
      const fullPath = parseLayerSegments(rawName, normalizedState.layerPath, { allowAnonymous: true });
      if (fullPath === null) continue;
      if (isUnconditional) {
        registerLayerPath(activeCtx.layerRoot, fullPath);
      } else {
        markConditionalLayerPath(activeCtx.layerRoot, fullPath);
      }
      rules.push(...parseCssRulesRecursive(body, { ...normalizedState, layerPath: fullPath }, activeCtx));
    } else if (/^@(?:supports|container|scope|document|starting-style)\b/i.test(prelude)) {
      const normCond = normalizeAtCondition(prelude);
      rules.push(
        ...parseCssRulesRecursive(
          body,
          { ...normalizedState, conditionChain: [...normalizedState.conditionChain, normCond] },
          activeCtx
        )
      );
    } else if (/^@property\b/i.test(decodeCssEscapes(prelude))) {
      const name = decodeCssEscapes(prelude).replace(/^@property\b/i, "").trim();
      activeCtx.propertyRules.push({ body, name, prelude });
    } else if (/^@(?:-webkit-)?keyframes\b/i.test(prelude)) {
      activeCtx.keyframes.push({ body, prelude });
    } else if (!prelude.startsWith("@")) {
      rules.push(...parseStyleRuleBody(body, prelude, normalizedState, activeCtx));
    }
  }

  if (isRootCall) {
    for (const rule of rules) {
      rule.layerRoot = activeCtx.layerRoot;
    }
    rules.propertyRules = activeCtx.propertyRules;
    rules.keyframes = activeCtx.keyframes;
  }

  return rules;
}

function splitTopLevelDeclarations(body) {
  const parts = [];
  let start = 0;
  let quote = "";
  let parenDepth = 0;
  let bracketDepth = 0;
  let braceDepth = 0;

  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (quote) {
      if (ch === "\\") i += 1;
      else if (ch === quote) quote = "";
      continue;
    }
    if (ch === "/" && body[i + 1] === "*") {
      const end = body.indexOf("*/", i + 2);
      if (end === -1) break;
      i = end + 1;
      continue;
    }
    if (ch === "\\") {
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "(") parenDepth += 1;
    else if (ch === ")") parenDepth = Math.max(0, parenDepth - 1);
    else if (ch === "[") bracketDepth += 1;
    else if (ch === "]") bracketDepth = Math.max(0, bracketDepth - 1);
    else if (ch === "{") braceDepth += 1;
    else if (ch === "}") braceDepth = Math.max(0, braceDepth - 1);
    else if (ch === ";" && parenDepth === 0 && bracketDepth === 0 && braceDepth === 0) {
      parts.push(body.slice(start, i));
      start = i + 1;
    }
  }
  if (start < body.length) parts.push(body.slice(start));
  return parts;
}

export function parseDeclarations(body) {
  const decls = [];
  for (const rawDecl of splitTopLevelDeclarations(body)) {
    const colonIdx = rawDecl.indexOf(":");
    if (colonIdx === -1) continue;
    const prop = rawDecl.slice(0, colonIdx).trim().toLowerCase();
    const val = rawDecl.slice(colonIdx + 1).trim();
    if (!prop) continue;
    const { cleanVal, important } = parseImportantPriority(val);
    decls.push({ cleanVal, important, prop, val });
  }
  return decls;
}

export function isSubset(subset, superset) {
  for (const item of subset) {
    if (!superset.has(item)) return false;
  }
  return true;
}

export function parseThemeTokens(css, selectorMarker) {
  const startIdx = css.indexOf(selectorMarker);
  if (startIdx === -1) return new Map();
  const braceStart = css.indexOf("{", startIdx);
  if (braceStart === -1) return new Map();
  let depth = 0;
  let braceEnd = -1;
  for (let i = braceStart; i < css.length; i += 1) {
    if (css[i] === "{") depth += 1;
    else if (css[i] === "}") {
      depth -= 1;
      if (depth === 0) {
        braceEnd = i;
        break;
      }
    }
  }
  if (braceEnd === -1) return new Map();
  const body = css.slice(braceStart + 1, braceEnd);
  const map = new Map();
  for (const decl of body.split(";")) {
    const idx = decl.indexOf(":");
    if (idx === -1) continue;
    const key = decl.slice(0, idx).trim();
    const val = decl.slice(idx + 1).trim();
    if (key.startsWith("--")) map.set(key, val);
  }
  return map;
}
