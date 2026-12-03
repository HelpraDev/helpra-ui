import {
  ANIMATION_DIRECTION_KEYWORDS,
  ANIMATION_FILL_MODE_KEYWORDS,
  ANIMATION_PLAY_STATE_KEYWORDS,
  ANIMATION_TIMING_FUNCTIONS,
  ANIMATION_TIMING_KEYWORDS,
  CSS_MATH_FUNCTIONS,
  CSS_WIDE_KEYWORDS,
  containsVarCall,
  splitTokenLayers,
  tokenizeCssValue,
  validateTimingFunction
} from "./animation-tokenizer.mjs";
import { decodeCssEscapes, parseImportantPriority } from "./syntax.mjs";

export { decodeCssEscapes, tokenizeCssValue };

/**
 * Validates and classifies a single `animation` or `animation-name` declaration per CSS Animations Level 1.
 * Tokenizes first so escaped commas stay within idents, then splits layers on `comma` tokens only.
 * Discards range-invalid or syntactically malformed declarations BEFORE cascade precedence.
 */
export function parseAnimationDeclaration(prop, cleanVal) {
  const trimmed = cleanVal.trim();
  if (!trimmed) return { valid: false, isNone: false };

  const allTokens = tokenizeCssValue(trimmed);
  if (!allTokens || allTokens.length === 0) return { valid: false, isNone: false };

  if (allTokens.length === 1 && allTokens[0].type === "ident") {
    const kw = allTokens[0].lower;
    if (kw === "none" || kw === "initial" || kw === "unset" || kw === "revert") {
      return { valid: true, isNone: true };
    }
    if (kw === "inherit" || kw === "revert-layer") {
      return { valid: true, isNone: false };
    }
  }

  const layers = splitTokenLayers(allTokens);
  if (!layers) return { valid: false, isNone: false };

  if (prop === "animation-name") {
    let allNone = true;
    for (const layerTokens of layers) {
      if (layerTokens.length !== 1) return { valid: false, isNone: false };
      const tok = layerTokens[0];
      if (tok.type === "function" && tok.name === "var") {
        allNone = false;
        continue;
      }
      if (tok.type === "ident") {
        if (CSS_WIDE_KEYWORDS.has(tok.lower)) return { valid: false, isNone: false };
        if (tok.lower !== "none") allNone = false;
        continue;
      }
      if (tok.type === "string") {
        allNone = false;
        continue;
      }
      return { valid: false, isNone: false };
    }
    return { valid: true, isNone: allNone };
  }

  let allLayersNone = true;
  let hasDynamicExpr = false;
  for (const tokens of layers) {
    if (tokens.some((tok) => tok.type === "function" && (tok.name === "var" || containsVarCall(tok.inner)))) {
      allLayersNone = false;
      hasDynamicExpr = true;
      continue;
    }

    let hasDuration = false;
    let hasDelay = false;
    let hasTiming = false;
    let hasIteration = false;
    let hasDirection = false;
    let hasFillMode = false;
    let hasPlayState = false;
    let animationName = null;

    for (const tok of tokens) {
      if (tok.type === "dimension") {
        if (tok.unit !== "s" && tok.unit !== "ms") return { valid: false, isNone: false };
        if (!hasDuration) {
          if (!(tok.value >= 0)) return { valid: false, isNone: false };
          hasDuration = true;
          continue;
        }
        if (!hasDelay) {
          hasDelay = true;
          continue;
        }
        return { valid: false, isNone: false };
      }

      if (tok.type === "percentage") return { valid: false, isNone: false };

      if (tok.type === "number") {
        if (hasIteration || !(tok.value >= 0)) return { valid: false, isNone: false };
        hasIteration = true;
        continue;
      }

      if (tok.type === "function") {
        if (CSS_MATH_FUNCTIONS.has(tok.name)) {
          if (!tok.inner) return { valid: false, isNone: false };
          hasDynamicExpr = true;
          const looksLikeTime = /(?:\d|\.)(?:m?s)(?![a-zA-Z0-9_\-\u0080-\uFFFF])/i.test(tok.inner);
          if (looksLikeTime) {
            if (!hasDuration) hasDuration = true;
            else if (!hasDelay) hasDelay = true;
            else return { valid: false, isNone: false };
          } else if (!hasIteration) {
            hasIteration = true;
          } else if (!hasDuration) {
            hasDuration = true;
          } else if (!hasDelay) {
            hasDelay = true;
          } else {
            return { valid: false, isNone: false };
          }
          continue;
        }
        if (!ANIMATION_TIMING_FUNCTIONS.has(tok.name) || hasTiming) {
          return { valid: false, isNone: false };
        }
        const timingCheck = validateTimingFunction(tok);
        if (!timingCheck.valid) return { valid: false, isNone: false };
        if (timingCheck.dynamic) hasDynamicExpr = true;
        hasTiming = true;
        continue;
      }

      if (tok.type === "string") {
        if (animationName !== null) return { valid: false, isNone: false };
        animationName = tok.raw;
        continue;
      }

      if (tok.type === "ident") {
        if (CSS_WIDE_KEYWORDS.has(tok.lower)) return { valid: false, isNone: false };
        if (!hasTiming && ANIMATION_TIMING_KEYWORDS.has(tok.lower)) {
          hasTiming = true;
          continue;
        }
        if (!hasIteration && tok.lower === "infinite") {
          hasIteration = true;
          continue;
        }
        if (!hasDirection && ANIMATION_DIRECTION_KEYWORDS.has(tok.lower)) {
          hasDirection = true;
          continue;
        }
        if (!hasFillMode && ANIMATION_FILL_MODE_KEYWORDS.has(tok.lower)) {
          hasFillMode = true;
          continue;
        }
        if (!hasPlayState && ANIMATION_PLAY_STATE_KEYWORDS.has(tok.lower)) {
          hasPlayState = true;
          continue;
        }
        if (animationName !== null) return { valid: false, isNone: false };
        animationName = tok.lower;
        continue;
      }

      return { valid: false, isNone: false };
    }

    if (animationName !== null && animationName !== "none") {
      allLayersNone = false;
    }
  }

  // Dynamic math/var expressions cannot be statically proven valid for a reduce disable.
  if (allLayersNone && hasDynamicExpr) {
    return { valid: false, isNone: false };
  }

  return { valid: true, isNone: allLayersNone };
}

export function resolveEffectiveAnimation(decls) {
  let winner = null;
  for (const decl of decls) {
    if (decl.prop !== "animation" && decl.prop !== "animation-name") continue;
    const { cleanVal, important } =
      typeof decl.important === "boolean" && typeof decl.cleanVal === "string"
        ? decl
        : parseImportantPriority(decl.val);
    const parsed = parseAnimationDeclaration(decl.prop, cleanVal);
    if (!parsed.valid) continue;
    if (winner === null || (important && !winner.important) || important === winner.important) {
      winner = { important, isNone: parsed.isNone };
    }
  }
  return winner;
}
