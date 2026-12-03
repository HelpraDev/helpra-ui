import { collapseWhitespaceOutsideQuotes } from "../css-gates/at-rules.mjs";
import {
  analyzeMediaChain,
  isFullyTransparentFunc,
  parseCssRulesRecursive,
  parseDeclarations,
  splitTopLevelCommas,
  stripCommentsAndDataUris
} from "../css-gates/parse.mjs";
import { auditSelectShadowRules } from "../css-gates/select-shadow.mjs";
import {
  attrSelectorMatchesClassNames,
  expandSubjectBranches,
  isBranchDisabled,
  parseAttrSelector,
  splitSelectorCombinators
} from "../css-gates/selectors.mjs";
import { isCanonicalFocusRingLayer, resolveControlShadowDeclarations } from "../css-gates/shadow-values.mjs";
import { decodeCssEscapes } from "../css-gates/syntax.mjs";

const HEX_RE = /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g;
const COLOR_FN_RE = /\b(rgba?|hsla?)\(\s*([^)]*)\)/gi;
const SHADOW_FLOAT_RE = /--shadow-float\b/g;
const PRIMARY_BG_RE = /--primary-(?:bg|contrast)\b/g;

const TRANSPARENT_BG_RE = /^(?:transparent|none)$/i;
const ZERO_OR_NONE_RE = /^(?:0(?:px|rem|em|%)?|none|hidden|transparent)$/i;
const FULL_WIDTH_RE = /^100%$/i;
const BORDER_PROP_RE =
  /^border(?:-(?:top|right|bottom|left|inline|inline-start|inline-end|block|block-start|block-end))?(?:-(?:width|style|color))?$/i;

const LIFTED_BUTTON_CLASSES = new Set([
  "helpra-button--primary",
  "helpra-button--secondary",
  "helpra-button--danger"
]);
const PASSIVE_BADGE_ROLES = new Set(["note", "none", "presentation", "status"]);

function stripCssUrlsAndStrings(input) {
  let out = "";
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i += 1;
      while (i < input.length) {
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
      out += " ";
      continue;
    }
    const prev = i > 0 ? input[i - 1] : "";
    if (!/[A-Za-z0-9_-]/.test(prev) && input.slice(i, i + 4).toLowerCase() === "url(") {
      i += 4;
      let depth = 1;
      while (i < input.length && depth > 0) {
        const c = input[i];
        if (c === "\\") {
          i += 2;
          continue;
        }
        if (c === '"' || c === "'") {
          const q = c;
          i += 1;
          while (i < input.length) {
            if (input[i] === "\\") {
              i += 2;
              continue;
            }
            if (input[i] === q) {
              i += 1;
              break;
            }
            i += 1;
          }
          continue;
        }
        if (c === "(") depth += 1;
        else if (c === ")") depth -= 1;
        i += 1;
      }
      out += " ";
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

function branchHasClass(tokens, className) {
  return tokens.some(
    (tok) =>
      (tok.kind === "class" && tok.name === className) ||
      (tok.kind === "attr" && attrSelectorMatchesClassNames(tok.raw, [className]))
  );
}

function branchHasFocusVisible(tokens) {
  return tokens.some((tok) => tok.kind === "pseudo-class" && tok.name === "focus-visible" && tok.args === null);
}

function branchHasRoleSwitch(tokens) {
  return tokens.some((tok) => {
    if (tok.kind !== "attr") return false;
    const parsed = parseAttrSelector(tok.raw);
    return parsed?.name === "role" && parsed.op === "=" && parsed.val.toLowerCase() === "switch";
  });
}

function branchTargetsInteractiveBadge(tokens) {
  if (!branchHasClass(tokens, "helpra-badge")) return false;
  return tokens.some((tok) => {
    if (tok.kind === "type" && (tok.name === "button" || tok.name === "a" || tok.name === "input" || tok.name === "summary")) {
      return true;
    }
    if (tok.kind === "attr") {
      const parsed = parseAttrSelector(tok.raw);
      if (parsed?.name === "role" && parsed.val && !PASSIVE_BADGE_ROLES.has(parsed.val.toLowerCase())) return true;
      if (parsed?.name === "href" || parsed?.name === "contenteditable") return true;
    }
    return false;
  });
}

function auditBadgeRule(rel, rawSel, branch, effective, hasImportant, violations) {
  if (branchTargetsInteractiveBadge(branch.tokens)) {
    violations.push(`${rel} [ds-strict:interactive-badge] interactive selector "${rawSel}" must not use .helpra-badge`);
  }
  if (!branchHasClass(branch.tokens, "helpra-badge")) return;
  if (hasImportant) {
    violations.push(`${rel} [ds-strict:badge-shadow] selector "${rawSel}" must not use !important on box-shadow/all`);
  }
  if (effective !== null) {
    const val = decodeCssEscapes(effective.cleanVal).trim().toLowerCase();
    if (effective.prop !== "box-shadow" || val !== "none") {
      violations.push(
        `${rel} [ds-strict:badge-shadow] .helpra-badge must keep box-shadow: none (got ${effective.prop}: ${effective.cleanVal} on "${rawSel}")`
      );
    }
  }
}

function auditButtonRule(rel, rawSel, branch, effective, hasImportant, kind, violations) {
  const isDisabled = isBranchDisabled(branch.tokens);
  const hasFocus = branchHasFocusVisible(branch.tokens);
  const isLifted = Array.from(LIFTED_BUTTON_CLASSES).some((cls) => branchHasClass(branch.tokens, cls));
  const isGhost = branchHasClass(branch.tokens, "helpra-button--ghost");

  if (!isLifted && !isGhost) return;
  if (hasImportant) {
    violations.push(`${rel} [ds-strict:button-shadow] selector "${rawSel}" must not use !important on box-shadow/all`);
  }
  if (effective === null) return;

  if (isLifted) {
    const expected = isDisabled ? "none" : hasFocus ? "lift+focus-ring" : "lift";
    if (effective.prop !== "box-shadow" || kind !== expected) {
      violations.push(
        `${rel} [ds-strict:button-shadow] "${rawSel}" must declare canonical ${expected} box-shadow (got ${effective.prop}: ${effective.cleanVal})`
      );
    }
    return;
  }

  const shadowValue = effective.cleanVal;
  const validGhost =
    effective.prop === "box-shadow" &&
    (hasFocus && !isDisabled
      ? isCanonicalFocusRingLayer(shadowValue)
      : decodeCssEscapes(shadowValue).trim().toLowerCase() === "none");
  if (!validGhost) {
    violations.push(
      `${rel} [ds-strict:button-shadow] ghost button "${rawSel}" must keep shadowless canon (got ${effective.prop}: ${effective.cleanVal})`
    );
  }
}

function auditHqRefRule(rel, rawSel, branch, decls, violations) {
  if (branchHasClass(branch.tokens, "hq-ref__curve")) {
    for (const decl of decls) {
      const prop = decodeCssEscapes(decl.prop).toLowerCase();
      const val = decodeCssEscapes(decl.cleanVal).trim().toLowerCase();
      if ((prop === "display" && val === "none") || (prop === "visibility" && val === "hidden") || (prop === "opacity" && val === "0")) {
        violations.push(`${rel} [ds-strict:hq-ref-curve-hidden] .hq-ref__curve must always stay visible (got ${prop}: ${val} on "${rawSel}")`);
      }
    }
  }

  if (!branchHasClass(branch.tokens, "hq-ref")) return;
  if (branchHasFocusVisible(branch.tokens)) return;

  for (const decl of decls) {
    const prop = decodeCssEscapes(decl.prop).toLowerCase();
    const val = decodeCssEscapes(decl.cleanVal).trim();
    if ((prop === "background" || prop === "background-color") && !TRANSPARENT_BG_RE.test(val)) {
      violations.push(`${rel} [ds-strict:hq-ref-surface] .hq-ref selector "${rawSel}" must stay transparent (got ${prop}: ${val})`);
    }
    if (prop === "box-shadow" && val.toLowerCase() !== "none") {
      violations.push(`${rel} [ds-strict:hq-ref-shadow] .hq-ref selector "${rawSel}" must not declare box-shadow (${val})`);
    }
    if (BORDER_PROP_RE.test(prop) && !ZERO_OR_NONE_RE.test(val)) {
      violations.push(`${rel} [ds-strict:hq-ref-border] .hq-ref selector "${rawSel}" must keep border: 0 (got ${prop}: ${val})`);
    }
  }
}

function auditFileCardRule(rel, rawSel, branch, decls, violations) {
  if (!branchHasClass(branch.tokens, "helpra-file-card")) return;
  for (const decl of decls) {
    const prop = decodeCssEscapes(decl.prop).toLowerCase();
    const val = decodeCssEscapes(decl.cleanVal).trim();
    if ((prop === "width" || prop === "inline-size" || prop === "min-width" || prop === "min-inline-size") && FULL_WIDTH_RE.test(val)) {
      violations.push(
        `${rel} [ds-strict:file-card-full-width] .helpra-file-card selector "${rawSel}" must use fit-content, never ${prop}: ${val}`
      );
    }
  }
}

/**
 * Runs strict Helpra DS CSS invariants on component or app CSS (excluding canonical token definitions).
 */
export function auditDsStrictCss(raw, rel = "inline.css", options = {}) {
  const { checkForbiddenTokens = true, requireSelectBaseRule = false } = options;
  const violations = [];
  const cleaned = stripCommentsAndDataUris(raw);
  const rules = parseCssRulesRecursive(cleaned);
  auditSelectShadowRules(rel, rules, violations, { requireBaseRule: requireSelectBaseRule });

  for (const rule of rules) {
    const decls = parseDeclarations(rule.body);

    if (checkForbiddenTokens) {
      for (const decl of decls) {
        const prop = decodeCssEscapes(decl.prop);
        const val = decl.val;
        const colorScanVal = stripCssUrlsAndStrings(val);
        for (const m of colorScanVal.matchAll(HEX_RE)) {
          violations.push(`${rel} [ds-strict:no-invented-colors:raw-hex] raw hex color ${m[0]} in "${decl.prop}: ${val}" is forbidden outside tokens*.css`);
        }
        for (const m of colorScanVal.matchAll(COLOR_FN_RE)) {
          const fn = (m[1] ?? "").toLowerCase();
          if (fn === "rgba") {
            violations.push(`${rel} [ds-strict:forbidden-rgba] raw ${m[0]} in "${decl.prop}: ${val}" is forbidden outside tokens*.css`);
          } else if (!isFullyTransparentFunc(m[2] ?? "")) {
            violations.push(`${rel} [ds-strict:no-invented-colors:raw-color-fn] raw color ${m[0]} in "${decl.prop}: ${val}" is forbidden outside tokens*.css`);
          }
        }
        for (const target of [prop, val]) {
          for (const m of target.matchAll(SHADOW_FLOAT_RE)) {
            violations.push(`${rel} [ds-strict:forbidden-shadow-float] ${m[0]} in "${decl.prop}: ${val}" is forbidden; use --shadow-lift or --shadow-overlay`);
          }
          for (const m of target.matchAll(PRIMARY_BG_RE)) {
            violations.push(`${rel} [ds-strict:forbidden-primary-bg] deprecated ${m[0]} in "${decl.prop}: ${val}" is forbidden`);
          }
        }
      }
    }

    const mediaInfo = analyzeMediaChain(rule.mediaChain);
    if (mediaInfo.hasForcedColors) continue;

    const { effective, hasImportant, kind } = resolveControlShadowDeclarations(decls);

    for (const rawSel of splitTopLevelCommas(rule.prelude)) {
      const trimmedSel = rawSel.trim();
      const normalized = collapseWhitespaceOutsideQuotes(trimmedSel);
      const { segments } = splitSelectorCombinators(normalized);
      const subject = segments[segments.length - 1];
      if (!subject) continue;

      for (const branch of expandSubjectBranches(subject)) {
        if (branchHasRoleSwitch(branch.tokens) && !branchHasClass(branch.tokens, "helpra-switch")) {
          violations.push(`${rel} [ds-strict:custom-switch] selector "${trimmedSel}" styles [role="switch"] without .helpra-switch`);
        }
        auditBadgeRule(rel, trimmedSel, branch, effective, hasImportant, violations);
        auditButtonRule(rel, trimmedSel, branch, effective, hasImportant, kind, violations);
        auditHqRefRule(rel, trimmedSel, branch, decls, violations);
        auditFileCardRule(rel, trimmedSel, branch, decls, violations);
      }
    }
  }

  return violations;
}
