import { collapseWhitespaceOutsideQuotes } from "./at-rules.mjs";
import {
  CSS_ESCAPE_PREFIX_RE,
  CSS_IDENT_PREFIX_RE,
  decodeCssEscapes,
  readBalancedGroup,
  splitTopLevelCommas
} from "./syntax.mjs";

const LEGACY_PSEUDO_ELEMENTS = new Set(["before", "after", "first-line", "first-letter"]);
const DISABLED_ATTR_RE = /^\[\s*disabled(?:\s*(?:[~|^$*]?=)|\s*\])/i;
const ARIA_DISABLED_TRUE_RE = /^\[\s*aria-disabled\s*=\s*(?:["']true["']|true)(?:\s+[is])?\s*\]$/i;

export function splitSelectorCombinators(selector) {
  const segments = [];
  const combinators = [];
  let current = "";
  let paren = 0;
  let bracket = 0;
  let quote = "";
  let pendingSpace = false;

  const flushSegment = (combinator) => {
    const trimmed = current.trim();
    if (trimmed) {
      segments.push(trimmed);
      if (combinator) combinators.push(combinator);
    } else if (combinator && combinators.length > 0) {
      combinators[combinators.length - 1] = combinator;
    }
    current = "";
    pendingSpace = false;
  };

  for (let i = 0; i < selector.length; i += 1) {
    const ch = selector[i];
    if (quote) {
      if (ch === "\\" && i + 1 < selector.length) {
        current += ch + selector[i + 1];
        i += 1;
        continue;
      }
      if (ch === quote) quote = "";
      current += ch;
      continue;
    }
    if (ch === "\\") {
      if (pendingSpace && current) current += " ";
      pendingSpace = false;
      const escMatch = CSS_ESCAPE_PREFIX_RE.exec(selector.slice(i));
      if (escMatch) {
        current += escMatch[0];
        i += escMatch[0].length - 1;
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      if (pendingSpace && current) current += " ";
      pendingSpace = false;
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === "(") {
      if (pendingSpace && current) current += " ";
      pendingSpace = false;
      paren += 1;
      current += ch;
      continue;
    }
    if (ch === ")") {
      paren = Math.max(0, paren - 1);
      current += ch;
      continue;
    }
    if (ch === "[") {
      if (pendingSpace && current) current += " ";
      pendingSpace = false;
      bracket += 1;
      current += ch;
      continue;
    }
    if (ch === "]") {
      bracket = Math.max(0, bracket - 1);
      current += ch;
      continue;
    }
    if (paren === 0 && bracket === 0) {
      if (ch === ">" || ch === "+" || ch === "~") {
        flushSegment(ch);
        continue;
      }
      if (/\s/.test(ch)) {
        if (current) flushSegment(" ");
        continue;
      }
    } else if (/\s/.test(ch)) {
      pendingSpace = true;
      continue;
    }
    if (pendingSpace && current) current += " ";
    pendingSpace = false;
    current += ch;
  }

  const tail = current.trim();
  if (tail) segments.push(tail);
  combinators.length = Math.max(0, segments.length - 1);
  return { combinators, segments };
}

export function tokenizeCompoundSelector(compound) {
  const tokens = [];
  let i = 0;
  const n = compound.length;

  while (i < n) {
    const ch = compound[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if (ch === "[") {
      const end = readBalancedGroup(compound, i, "[", "]");
      if (end === -1) return null;
      tokens.push({ kind: "attr", raw: compound.slice(i, end + 1) });
      i = end + 1;
      continue;
    }

    if (ch === ":") {
      const isDoubleColon = compound[i + 1] === ":";
      const start = i;
      i += isDoubleColon ? 2 : 1;
      const identMatch = CSS_IDENT_PREFIX_RE.exec(compound.slice(i));
      if (!identMatch) return null;
      const decodedName = decodeCssEscapes(identMatch[0]).toLowerCase();
      i += identMatch[0].length;
      let args = null;
      if (compound[i] === "(") {
        const end = readBalancedGroup(compound, i, "(", ")");
        if (end === -1) return null;
        args = compound.slice(i + 1, end).trim();
        i = end + 1;
      }
      const raw = compound.slice(start, i);
      if (isDoubleColon || (args === null && LEGACY_PSEUDO_ELEMENTS.has(decodedName))) {
        tokens.push({ args, kind: "pseudo-element", name: decodedName, raw });
      } else {
        tokens.push({ args, kind: "pseudo-class", name: decodedName, raw });
      }
      continue;
    }

    if (ch === "." || ch === "#") {
      const start = i;
      i += 1;
      const identMatch = CSS_IDENT_PREFIX_RE.exec(compound.slice(i));
      if (!identMatch) return null;
      const decodedName = decodeCssEscapes(identMatch[0]);
      i += identMatch[0].length;
      tokens.push({
        kind: ch === "." ? "class" : "id",
        name: decodedName,
        raw: compound.slice(start, i)
      });
      continue;
    }

    if (ch === "*") {
      tokens.push({ kind: "universal", raw: "*" });
      i += 1;
      continue;
    }

    const identMatch = CSS_IDENT_PREFIX_RE.exec(compound.slice(i));
    if (!identMatch) return null;
    const start = i;
    let decodedName = decodeCssEscapes(identMatch[0]).toLowerCase();
    i += identMatch[0].length;
    if (compound[i] === "|") {
      i += 1;
      if (compound[i] === "*") {
        tokens.push({ kind: "universal", raw: compound.slice(start, i + 1) });
        i += 1;
        continue;
      }
      const nsTagMatch = CSS_IDENT_PREFIX_RE.exec(compound.slice(i));
      if (!nsTagMatch) return null;
      decodedName = decodeCssEscapes(nsTagMatch[0]).toLowerCase();
      i += nsTagMatch[0].length;
    }
    tokens.push({ kind: "type", name: decodedName, raw: compound.slice(start, i) });
  }

  return tokens;
}

export function expandSubjectBranches(compound, depth = 0, inheritedCombinator = false) {
  if (depth > 6) return [];
  const tokens = tokenizeCompoundSelector(compound);
  if (tokens === null || tokens.length === 0) return [];
  if (tokens.some((tok) => tok.kind === "pseudo-element")) return [];

  const fnIdx = tokens.findIndex(
    (tok) => tok.kind === "pseudo-class" && (tok.name === "is" || tok.name === "where") && tok.args !== null
  );
  if (fnIdx === -1) return [{ hasCombinator: inheritedCombinator, tokens }];

  const fnTok = tokens[fnIdx];
  const restTokens = [...tokens.slice(0, fnIdx), ...tokens.slice(fnIdx + 1)];
  const innerSelectors = splitTopLevelCommas(fnTok.args);
  const expanded = [];

  for (const innerSel of innerSelectors) {
    const innerSegments = splitSelectorCombinators(collapseWhitespaceOutsideQuotes(innerSel)).segments;
    const innerSubject = innerSegments[innerSegments.length - 1];
    if (!innerSubject) continue;
    const branchHasCombinator = inheritedCombinator || innerSegments.length > 1;
    const innerBranches = expandSubjectBranches(innerSubject, depth + 1, branchHasCombinator);
    for (const innerBranch of innerBranches) {
      const mergedCompound = [...restTokens, ...innerBranch.tokens];
      const nextFn = mergedCompound.findIndex(
        (tok) => tok.kind === "pseudo-class" && (tok.name === "is" || tok.name === "where") && tok.args !== null
      );
      if (nextFn === -1) {
        expanded.push({ hasCombinator: innerBranch.hasCombinator, tokens: mergedCompound });
      } else {
        const mergedStr = mergedCompound.map((tok) => tok.raw).join("");
        expanded.push(...expandSubjectBranches(mergedStr, depth + 1, innerBranch.hasCombinator));
      }
    }
  }

  return expanded;
}

export function isDisabledToken(tok) {
  if (tok.kind === "pseudo-class" && tok.name === "disabled" && tok.args === null) return true;
  if (tok.kind === "attr") {
    const decodedAttr = decodeCssEscapes(tok.raw);
    if (DISABLED_ATTR_RE.test(decodedAttr) || ARIA_DISABLED_TRUE_RE.test(decodedAttr)) return true;
  }
  return false;
}

export function isBranchDisabled(branchTokens) {
  return branchTokens.some(isDisabledToken);
}

export function isNotDisabledOnlyToken(tok) {
  if (tok.kind !== "pseudo-class" || tok.name !== "not" || !tok.args) return false;
  const parts = splitTopLevelCommas(tok.args);
  if (parts.length === 0) return false;
  return parts.every((part) => {
    const segs = splitSelectorCombinators(collapseWhitespaceOutsideQuotes(part)).segments;
    if (segs.length !== 1) return false;
    const innerTokens = tokenizeCompoundSelector(segs[0]);
    return innerTokens !== null && innerTokens.length > 0 && innerTokens.every(isDisabledToken);
  });
}

export function parseAttrSelector(rawAttr) {
  const inner = rawAttr.slice(1, -1).trim();
  const m =
    /^([a-zA-Z0-9_\\-]+)\s*(?:([~|^$*]?=)\s*(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|([^\s\]]+))(?:\s+([iIsS]))?)?$/.exec(
      inner
    );
  if (!m) return null;
  return {
    caseInsensitive: (m[6] ?? "").toLowerCase() === "i",
    name: decodeCssEscapes(m[1]).toLowerCase(),
    op: m[2] ?? null,
    val: decodeCssEscapes(m[3] ?? m[4] ?? m[5] ?? "")
  };
}

export function attrSelectorMatchesClassNames(rawAttr, targetClasses) {
  const parsed = parseAttrSelector(rawAttr);
  if (!parsed || parsed.name !== "class" || !parsed.op || !parsed.val) return false;
  const { caseInsensitive, op, val } = parsed;

  const normVal = caseInsensitive ? val.toLowerCase() : val;
  for (const canonical of targetClasses) {
    const target = caseInsensitive ? canonical.toLowerCase() : canonical;
    if (op === "=") {
      if (normVal.split(/\s+/).includes(target)) return true;
    } else if (op === "~=") {
      if (normVal === target || normVal.startsWith(`${target}--`)) return true;
    } else if (op === "|=") {
      if (target === normVal || target.startsWith(`${normVal}-`)) return true;
    } else if (op === "^=") {
      if (target.startsWith(normVal) || normVal.startsWith(target)) return true;
    } else if (op === "$=") {
      if (target.endsWith(normVal)) return true;
    } else if (op === "*=") {
      if (target.includes(normVal)) return true;
    }
  }
  return false;
}
