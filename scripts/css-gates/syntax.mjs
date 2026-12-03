// CSS Syntax Level 3 escape sequence (hex escape with optional single trailing whitespace, or single escaped char).
export const CSS_ESCAPE_PREFIX_RE = /^\\(?:[0-9a-fA-F]{1,6}(?:\r\n|[ \t\r\n\f])?|[^\n\r\f])/;

// CSS Syntax Level 3 identifier code points: ASCII, non-ASCII >= U+0080 (incl. Cyrillic/Unicode), '_', '-', and CSS escapes.
export const CSS_IDENT_PREFIX_RE =
  /^(?:--|-?(?:[a-zA-Z_\u0080-\uFFFF]|\\(?:[0-9a-fA-F]{1,6}(?:\r\n|[ \t\r\n\f])?|[^\n\r\f0-9a-fA-F])))(?:[a-zA-Z0-9_\-\u0080-\uFFFF]|\\(?:[0-9a-fA-F]{1,6}(?:\r\n|[ \t\r\n\f])?|[^\n\r\f0-9a-fA-F]))*/;

/**
 * Decodes CSS Syntax Level 3 escapes (`\HHHHHH[optional single whitespace]` and `\<char>`).
 */
export function decodeCssEscapes(raw) {
  if (!raw.includes("\\")) return raw;
  return raw.replace(/\\(?:([0-9a-fA-F]{1,6})(?:\r\n|[ \t\r\n\f])?|([^\n\r\f]))/g, (_m, hex, ch) => {
    if (hex !== undefined) {
      const cp = Number.parseInt(hex, 16);
      if (cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return "\uFFFD";
      return String.fromCodePoint(cp);
    }
    return ch ?? "";
  });
}

export function stripCommentsAndDataUris(css) {
  let out = css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
  out = out.replace(/url\(\s*(['"]?)data:[^)]*\1\s*\)/gi, (m) => m.replace(/[^\n]/g, " "));
  return out;
}

export function isFullyTransparentFunc(inner) {
  const trimmed = inner.trim();
  if (/^0\s*,\s*0\s*,\s*0\s*,\s*0(?:\.0+)?$/.test(trimmed)) return true;
  if (/^0\s+0\s+0\s*\/\s*0(?:\.0+)?%?$/.test(trimmed)) return true;
  return false;
}

export function splitTopLevelCommas(input, { preserveEmpty = false } = {}) {
  const parts = [];
  let start = 0;
  let parenDepth = 0;
  let bracketDepth = 0;
  let quote = "";
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (quote) {
      if (ch === "\\") i += 1;
      else if (ch === quote) quote = "";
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
    else if (ch === "," && parenDepth === 0 && bracketDepth === 0) {
      const part = input.slice(start, i).trim();
      if (part || preserveEmpty) parts.push(part);
      start = i + 1;
    }
  }
  const tail = input.slice(start).trim();
  if (tail || preserveEmpty) parts.push(tail);
  return parts;
}

export function readBalancedGroup(input, startIdx, openCh, closeCh) {
  let depth = 0;
  let quote = "";
  for (let i = startIdx; i < input.length; i += 1) {
    const ch = input[i];
    if (quote) {
      if (ch === "\\") i += 1;
      else if (ch === quote) quote = "";
      continue;
    }
    if (ch === "\\") {
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === openCh) depth += 1;
    else if (ch === closeCh) {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * Parses a CSS declaration's trailing `!important` priority at a true top-level token boundary,
 * decoding CSS Syntax 3 escapes on the ident token (e.g. `1s spin !\69mportant`).
 */
export function parseImportantPriority(rawVal) {
  const withoutComments = rawVal.replace(/\/\*[\s\S]*?\*\//g, " ");
  let lastTopLevelBang = -1;
  let quote = "";
  let parenDepth = 0;

  for (let i = 0; i < withoutComments.length; i += 1) {
    const ch = withoutComments[i];
    if (quote) {
      if (ch === "\\") i += 1;
      else if (ch === quote) quote = "";
      continue;
    }
    if (ch === "\\") {
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "(") parenDepth += 1;
    else if (ch === ")") parenDepth = Math.max(0, parenDepth - 1);
    else if (ch === "!" && parenDepth === 0) lastTopLevelBang = i;
  }

  if (lastTopLevelBang !== -1) {
    const afterBang = withoutComments.slice(lastTopLevelBang + 1).trim();
    const identMatch = CSS_IDENT_PREFIX_RE.exec(afterBang);
    if (identMatch && identMatch[0].length === afterBang.length) {
      if (decodeCssEscapes(afterBang).toLowerCase() === "important") {
        return {
          cleanVal: withoutComments.slice(0, lastTopLevelBang).trim(),
          important: true
        };
      }
    }
  }

  return { cleanVal: rawVal.trim(), important: false };
}
