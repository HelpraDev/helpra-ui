import {
  markConditionalLayerPath,
  normalizeAtCondition,
  parseLayerSegments,
  registerLayerPath
} from "./at-rules.mjs";
import { CSS_ESCAPE_PREFIX_RE, decodeCssEscapes, splitTopLevelCommas } from "./syntax.mjs";

function replaceNestingAmpersand(selector, parentRef) {
  let out = "";
  let quote = "";
  let hadAmpersand = false;

  for (let i = 0; i < selector.length; i += 1) {
    const ch = selector[i];
    if (quote) {
      if (ch === "\\" && i + 1 < selector.length) {
        out += ch + selector[i + 1];
        i += 1;
        continue;
      }
      if (ch === quote) quote = "";
      out += ch;
      continue;
    }
    if (ch === "\\") {
      const escMatch = CSS_ESCAPE_PREFIX_RE.exec(selector.slice(i));
      if (escMatch) {
        out += escMatch[0];
        i += escMatch[0].length - 1;
      } else {
        out += ch;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      out += ch;
      continue;
    }
    if (ch === "&") {
      hadAmpersand = true;
      out += parentRef;
      continue;
    }
    out += ch;
  }

  return { hadAmpersand, value: out };
}

export function combineNestedPrelude(parentPrelude, childPrelude) {
  const parentList = splitTopLevelCommas(parentPrelude);
  const parentRef = parentList.length === 1 ? parentList[0] : `:is(${parentPrelude})`;
  const childList = splitTopLevelCommas(childPrelude);
  const combined = [];

  for (const childSel of childList) {
    const trimmed = childSel.trim();
    if (!trimmed) continue;
    const replaced = replaceNestingAmpersand(trimmed, parentRef);
    if (replaced.hadAmpersand) {
      combined.push(replaced.value);
    } else {
      combined.push(`${parentRef} ${trimmed}`);
    }
  }

  return combined.join(", ");
}

/**
 * Desugars CSS Nesting Level 1 inside a style rule body, emitting declaration chunks and nested
 * style and group rules in exact source order.
 */
export function parseStyleRuleBody(body, parentPrelude, normalizedState, activeCtx) {
  const rules = [];
  const isUnconditional = normalizedState.conditionChain.length === 0 && normalizedState.mediaChain.length === 0;
  let declBuffer = "";
  let hasNested = false;
  let i = 0;
  const n = body.length;

  const flushDeclarations = () => {
    if (declBuffer.trim().length > 0) {
      rules.push({
        body: declBuffer,
        conditionChain: normalizedState.conditionChain,
        layerPath: normalizedState.layerPath,
        mediaChain: normalizedState.mediaChain,
        prelude: parentPrelude
      });
      declBuffer = "";
    }
  };

  while (i < n) {
    while (i < n && /\s/.test(body[i])) i += 1;
    if (i >= n) break;

    const start = i;
    let bracePos = -1;
    let semiPos = -1;
    let quote = "";
    let paren = 0;
    let bracket = 0;

    while (i < n) {
      const ch = body[i];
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
      if (ch === "(") {
        paren += 1;
        i += 1;
        continue;
      }
      if (ch === ")") {
        paren = Math.max(0, paren - 1);
        i += 1;
        continue;
      }
      if (ch === "[") {
        bracket += 1;
        i += 1;
        continue;
      }
      if (ch === "]") {
        bracket = Math.max(0, bracket - 1);
        i += 1;
        continue;
      }
      if (paren === 0 && bracket === 0) {
        if (ch === "{") {
          bracePos = i;
          break;
        }
        if (ch === ";") {
          semiPos = i;
          break;
        }
      }
      i += 1;
    }

    if (semiPos !== -1) {
      declBuffer += `${body.slice(start, semiPos + 1)}\n`;
      i = semiPos + 1;
      continue;
    }

    if (bracePos === -1) {
      declBuffer += body.slice(start);
      break;
    }

    const nestedPrelude = body.slice(start, bracePos).trim();
    let depth = 1;
    let j = bracePos + 1;
    let bodyQuote = "";
    while (j < n && depth > 0) {
      const ch = body[j];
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
    const nestedBody = body.slice(bracePos + 1, j - 1);
    i = j;
    hasNested = true;
    flushDeclarations();

    if (/^@media\b/i.test(nestedPrelude)) {
      rules.push(
        ...parseStyleRuleBody(
          nestedBody,
          parentPrelude,
          { ...normalizedState, mediaChain: [...normalizedState.mediaChain, nestedPrelude] },
          activeCtx
        )
      );
    } else if (/^@layer\b/i.test(nestedPrelude)) {
      const rawName = nestedPrelude.replace(/^@layer\b/i, "");
      const fullPath = parseLayerSegments(rawName, normalizedState.layerPath, { allowAnonymous: true });
      if (fullPath === null) continue;
      if (isUnconditional) {
        registerLayerPath(activeCtx.layerRoot, fullPath);
      } else {
        markConditionalLayerPath(activeCtx.layerRoot, fullPath);
      }
      rules.push(
        ...parseStyleRuleBody(nestedBody, parentPrelude, { ...normalizedState, layerPath: fullPath }, activeCtx)
      );
    } else if (/^@(?:supports|container|scope|document|starting-style)\b/i.test(nestedPrelude)) {
      const normCond = normalizeAtCondition(nestedPrelude);
      rules.push(
        ...parseStyleRuleBody(
          nestedBody,
          parentPrelude,
          { ...normalizedState, conditionChain: [...normalizedState.conditionChain, normCond] },
          activeCtx
        )
      );
    } else if (/^@property\b/i.test(decodeCssEscapes(nestedPrelude))) {
      const name = decodeCssEscapes(nestedPrelude).replace(/^@property\b/i, "").trim();
      activeCtx.propertyRules?.push({ body: nestedBody, name, prelude: nestedPrelude });
    } else if (!nestedPrelude.startsWith("@")) {
      const combinedPrelude = combineNestedPrelude(parentPrelude, nestedPrelude);
      if (combinedPrelude) {
        rules.push(...parseStyleRuleBody(nestedBody, combinedPrelude, normalizedState, activeCtx));
      }
    }
  }

  flushDeclarations();
  if (!hasNested && rules.length === 0) {
    rules.push({
      body,
      conditionChain: normalizedState.conditionChain,
      layerPath: normalizedState.layerPath,
      mediaChain: normalizedState.mediaChain,
      prelude: parentPrelude
    });
  }

  return rules;
}
