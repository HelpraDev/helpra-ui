import { CSS_IDENT_PREFIX_RE, decodeCssEscapes } from "./syntax.mjs";

export const ANIMATION_TIMING_KEYWORDS = new Set([
  "linear",
  "ease",
  "ease-in",
  "ease-out",
  "ease-in-out",
  "step-start",
  "step-end"
]);
export const ANIMATION_TIMING_FUNCTIONS = new Set(["cubic-bezier", "steps", "linear"]);
const STEP_POSITION_KEYWORDS = new Set(["jump-start", "jump-end", "jump-none", "jump-both", "start", "end"]);
export const CSS_MATH_FUNCTIONS = new Set(["calc", "min", "max", "clamp", "round", "mod", "rem", "abs", "sign"]);
export const ANIMATION_DIRECTION_KEYWORDS = new Set(["normal", "reverse", "alternate", "alternate-reverse"]);
export const ANIMATION_FILL_MODE_KEYWORDS = new Set(["none", "forwards", "backwards", "both"]);
export const ANIMATION_PLAY_STATE_KEYWORDS = new Set(["running", "paused"]);
export const CSS_WIDE_KEYWORDS = new Set(["initial", "inherit", "unset", "revert", "revert-layer"]);

const CSS_NUMBER_PREFIX_RE = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?/i;

export function containsVarCall(input) {
  let i = 0;
  const n = input.length;
  while (i < n) {
    const ch = input[i];
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i += 1;
      while (i < n) {
        if (input[i] === "\\") {
          i += 2;
          continue;
        }
        if (input[i] === quote) {
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }
    const identMatch = CSS_IDENT_PREFIX_RE.exec(input.slice(i));
    if (identMatch) {
      const ident = identMatch[0];
      i += ident.length;
      if (input[i] === "(" && decodeCssEscapes(ident).toLowerCase() === "var") {
        return true;
      }
      continue;
    }
    i += 1;
  }
  return false;
}

function startsCssNumber(input, idx) {
  const ch = input[idx];
  const next = input[idx + 1] ?? "";
  const next2 = input[idx + 2] ?? "";
  if (ch >= "0" && ch <= "9") return true;
  if (ch === "." && next >= "0" && next <= "9") return true;
  if ((ch === "+" || ch === "-") && ((next >= "0" && next <= "9") || (next === "." && next2 >= "0" && next2 <= "9"))) {
    return true;
  }
  return false;
}

/**
 * CSS Syntax Level 3 value tokenizer producing typed tokens including top-level `comma` tokens.
 * Escaped commas (e.g. `sp\,in`) stay inside a single `ident` token, and escapes on identifiers,
 * function names, and dimension units are decoded before classification.
 */
export function tokenizeCssValue(input) {
  const tokens = [];
  let i = 0;
  const n = input.length;

  while (i < n) {
    while (i < n && /\s/.test(input[i])) i += 1;
    if (i >= n) break;

    const ch = input[i];
    if (ch === ",") {
      i += 1;
      tokens.push({ type: "comma", raw: "," });
      continue;
    }

    if (ch === '"' || ch === "'") {
      const start = i;
      const quote = ch;
      i += 1;
      let closed = false;
      while (i < n) {
        if (input[i] === "\\") {
          i += 2;
          continue;
        }
        if (input[i] === quote) {
          i += 1;
          closed = true;
          break;
        }
        i += 1;
      }
      if (!closed) return null;
      tokens.push({ type: "string", raw: input.slice(start, i) });
      continue;
    }

    if (startsCssNumber(input, i)) {
      const numMatch = CSS_NUMBER_PREFIX_RE.exec(input.slice(i));
      if (!numMatch) return null;
      const numRaw = numMatch[0];
      const value = Number(numRaw);
      i += numRaw.length;
      if (input[i] === "%") {
        i += 1;
        tokens.push({ type: "percentage", raw: `${numRaw}%`, value });
        continue;
      }
      const unitMatch = CSS_IDENT_PREFIX_RE.exec(input.slice(i));
      if (unitMatch) {
        const unit = unitMatch[0];
        i += unit.length;
        tokens.push({
          type: "dimension",
          raw: `${numRaw}${unit}`,
          value,
          unit: decodeCssEscapes(unit).toLowerCase()
        });
        continue;
      }
      tokens.push({ type: "number", raw: numRaw, value });
      continue;
    }

    const identMatch = CSS_IDENT_PREFIX_RE.exec(input.slice(i));
    if (identMatch) {
      const ident = identMatch[0];
      const decodedIdent = decodeCssEscapes(ident);
      i += ident.length;
      if (input[i] === "(") {
        const argStart = i;
        let depth = 0;
        let quote = "";
        while (i < n) {
          const c = input[i];
          if (quote) {
            if (c === "\\") i += 2;
            else if (c === quote) {
              quote = "";
              i += 1;
            } else {
              i += 1;
            }
            continue;
          }
          if (c === '"' || c === "'") {
            quote = c;
            i += 1;
            continue;
          }
          if (c === "(") depth += 1;
          else if (c === ")") {
            depth -= 1;
            i += 1;
            if (depth === 0) break;
            continue;
          }
          i += 1;
        }
        if (depth !== 0 || quote) return null;
        const inner = input.slice(argStart + 1, i - 1).trim();
        tokens.push({
          type: "function",
          name: decodedIdent.toLowerCase(),
          inner,
          raw: `${ident}${input.slice(argStart, i)}`
        });
        continue;
      }
      tokens.push({ type: "ident", raw: ident, lower: decodedIdent.toLowerCase() });
      continue;
    }

    return null;
  }

  return tokens;
}

export function splitTokenLayers(tokens) {
  const layers = [];
  let current = [];
  for (const tok of tokens) {
    if (tok.type === "comma") {
      if (current.length === 0) return null;
      layers.push(current);
      current = [];
    } else {
      current.push(tok);
    }
  }
  if (current.length === 0) return null;
  layers.push(current);
  return layers;
}

function isMathOrVarFunc(tok) {
  return tok.type === "function" && (CSS_MATH_FUNCTIONS.has(tok.name) || tok.name === "var") && tok.inner.length > 0;
}

export function validateTimingFunction(tok) {
  if (!tok.inner) return { valid: false, dynamic: false };
  const innerTokens = tokenizeCssValue(tok.inner);
  if (!innerTokens) return { valid: false, dynamic: false };
  const args = splitTokenLayers(innerTokens);
  if (!args) return { valid: false, dynamic: false };

  let dynamic = false;

  if (tok.name === "steps") {
    if (args.length < 1 || args.length > 2) return { valid: false, dynamic: false };
    let pos = null;
    if (args.length === 2) {
      if (args[1].length !== 1) return { valid: false, dynamic: false };
      const posTok = args[1][0];
      if (posTok.type === "function" && posTok.name === "var" && posTok.inner.length > 0) {
        dynamic = true;
      } else if (posTok.type === "ident" && STEP_POSITION_KEYWORDS.has(posTok.lower)) {
        pos = posTok.lower;
      } else {
        return { valid: false, dynamic: false };
      }
    }
    if (args[0].length !== 1) return { valid: false, dynamic: false };
    const countTok = args[0][0];
    if (isMathOrVarFunc(countTok)) {
      return { valid: true, dynamic: true };
    }
    if (countTok.type !== "number" || !/^[+-]?\d+$/.test(countTok.raw)) {
      return { valid: false, dynamic: false };
    }
    const minCount = pos === "jump-none" ? 2 : 1;
    return { valid: countTok.value >= minCount, dynamic };
  }

  if (tok.name === "cubic-bezier") {
    if (args.length !== 4) return { valid: false, dynamic: false };
    for (let idx = 0; idx < 4; idx += 1) {
      if (args[idx].length !== 1) return { valid: false, dynamic: false };
      const argTok = args[idx][0];
      if (isMathOrVarFunc(argTok)) {
        dynamic = true;
        continue;
      }
      if (argTok.type !== "number" || !Number.isFinite(argTok.value)) {
        return { valid: false, dynamic: false };
      }
      if ((idx === 0 || idx === 2) && (argTok.value < 0 || argTok.value > 1)) {
        return { valid: false, dynamic: false };
      }
    }
    return { valid: true, dynamic };
  }

  if (tok.name === "linear") {
    if (args.length < 2) return { valid: false, dynamic: false };
    // CSS Easing Level 2 <linear-stop>: <number> && <percentage>{1,2}?
    // Contiguous 1..2 percentages may appear either before OR after the output <number>, never split on both sides.
    const isNumTok = (t) => (t.type === "number" && Number.isFinite(t.value)) || isMathOrVarFunc(t);
    const isPctTok = (t) => (t.type === "percentage" && Number.isFinite(t.value)) || isMathOrVarFunc(t);
    for (const stopTokens of args) {
      if (stopTokens.length < 1 || stopTokens.length > 3) return { valid: false, dynamic: false };
      if (stopTokens.some(isMathOrVarFunc)) dynamic = true;
      const numFirst = isNumTok(stopTokens[0]) && stopTokens.slice(1).every(isPctTok);
      const pctFirst =
        stopTokens.length >= 2 &&
        isNumTok(stopTokens[stopTokens.length - 1]) &&
        stopTokens.slice(0, -1).every(isPctTok);
      if (!numFirst && !pctFirst) return { valid: false, dynamic: false };
    }
    return { valid: true, dynamic };
  }

  return { valid: false, dynamic: false };
}
