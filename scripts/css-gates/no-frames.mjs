import {
  analyzeMediaChain,
  parseCssRulesRecursive,
  parseDeclarations,
  splitTopLevelCommas,
  stripCommentsAndDataUris
} from "./parse.mjs";
import { splitSelectorCombinators, tokenizeCompoundSelector } from "./selectors.mjs";
import { decodeCssEscapes, readBalancedGroup } from "./syntax.mjs";

const BORDER = /^border(?:-(?!.*(?:radius|collapse|spacing)$)[a-z-]+)?$/;
const OUTLINE = /^outline(?:-(?:width|style|color))?$/;
const RESET = /^(?:0(?:px)?|none|hidden|transparent)$/i;
const SHADOW_TOKEN = /^--(?:shadow(?:-[\w-]+)?|segmented-selected-shadow)$/;
const SHADOW_REFERENCE = /^var\(\s*--shadow(?:-[\w-]+)?\s*\)$/;
const FOCUS_SHADOW = /^(?:inset\s+)?0\s+0\s+0\s+1px\s+var\(--(?:field-|selectable-)?focus-ring\)$/;
const FOCUS_OUTLINE = /^(?:1px solid var\(--(?:field-|selectable-)?focus-ring\)|2px solid transparent)$/;
const FORCED_FOCUS_OUTLINE = /^[12]px solid Highlight$/i;
const FORCED_FOCUS_COLOR = /^(?:CanvasText|Highlight|HighlightText)$/i;
const DROP_SHADOW = /\bdrop-shadow\(/gi;
const SYSTEM_COLOR = /^(?:(?:1(?:\.5)?px) solid )?(?:CanvasText|ButtonText|ButtonBorder|GrayText|Highlight|HighlightText)$/i;
const SEPARATOR = /^1px solid var\(--(?:hairline(?:-subtle)?|line)\)$/;

// Edges that divide content and the lines that connect items in outlines/threads.
const dividers = new Map([
  ["border-top", new Set([
    ".helpra-usage__provider + .helpra-usage__provider",
    ".helpra-project-list > li + li",
    ".helpra-project-list__details li",
    ".helpra-setup footer",
    ".helpra-plan__body",
    ".helpra-plan__rows .helpra-plan__rows > li::after",
    ".helpra-task-queue > details + details",
    ".helpra-waiting-list > li + li",
    ".helpra-advanced-section--divider",
    ".helpra-row-list--hairline > .helpra-row-card + .helpra-row-card",
    ".helpra-step-list__item + .helpra-step-list__item",
    ".helpra-choice-list--hairline > .helpra-choice-list__row + .helpra-choice-list__row",
    ".helpra-collapsible-code__pre",
    ".helpra-diff-card__expanded"
  ])],
  ["border-bottom", new Set([
    ".helpra-gen-card > header",
    ".helpra-knowledge__document > header",
    ".helpra-knowledge__sidebar",
    ".helpra-setup__bar",
    ".helpra-card__header",
    ".helpra-checklist-card__header",
    ".helpra-setting-row--divider",
    ".helpra-context-menu__header",
    ".helpra-table__head",
    ".helpra-table__cell",
    ".helpra-table-wrap--stack .helpra-table__row",
    ".helpra-stage__topbar",
    ".helpra-mobile-stack__bar",
    ".helpra-object-info-panel__head",
    ".helpra-window-bar"
  ])],
  ["border-inline-start", new Set([".helpra-plan__rows .helpra-plan__rows > li::before"])],
  ["border-inline-end", new Set([".helpra-knowledge__sidebar"])],
  ["border-left", new Set([".helpra-object-info-panel"])]
]);

const stateIndicator = new Set([".helpra-checkbox__box", ".helpra-radio-dot"]);

function requiresVisibleFocus(selector) {
  return splitSelectorCombinators(selector).segments.some((segment) =>
    tokenizeCompoundSelector(segment)?.some((token) => {
      if (token.kind !== "pseudo-class") return false;
      if (token.name === "focus-visible" && token.args === null) return true;
      return ["is", "where", "has"].includes(token.name) && token.args &&
        splitTopLevelCommas(token.args).every(requiresVisibleFocus);
    })
  );
}

function allowsFocus(selector) {
  // The search rail draws the text field's focus indicator on its wrapper.
  return selector === ".helpra-compact-rail-search:focus-within" || requiresVisibleFocus(selector);
}

function isFocusOutline(property, value, forcedColors) {
  if (property === "outline") {
    return FOCUS_OUTLINE.test(value) || (forcedColors && FORCED_FOCUS_OUTLINE.test(value));
  }
  if (property === "outline-width") return value === "1px";
  return forcedColors && property === "outline-color" && FORCED_FOCUS_COLOR.test(value);
}

function allowsBorder(property, value, selector) {
  if (SEPARATOR.test(value)) return dividers.get(property)?.has(selector);
  if (selector === ".hq-ref__curve") {
    return (property === "border-left" || property === "border-top") &&
      value === "1.5px solid var(--feed-quiet)";
  }
  const subject = splitSelectorCombinators(selector).segments.at(-1);
  return stateIndicator.has(subject) && (
    (property === "border" && /^(?:1px solid var\(--text-muted\)|1\.5px solid var\(--switch-off-border\))$/.test(value)) ||
    (property === "border-color" && /^var\(--(?:ink|disabled-line|selectable-indicator-accent)\)$/.test(value))
  );
}

// Canonical elevation is a short, blurred black shadow with a positive y-offset.
const DARK_LAYER = /^0\s+([\d.]+)px\s+([\d.]+)px(?:\s+-[\d.]+px)?\s+rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*(?:0?\.\d+|1)\s*\)$/i;

function isCompactLayer(value) {
  const match = DARK_LAYER.exec(value);
  if (!match) return false;
  const offset = Number(match[1]);
  const blur = Number(match[2]);
  return offset > 0 && offset <= 6 && blur > 0 && blur <= 16;
}

function isCompactFilter(value) {
  let remaining = value;
  while (remaining.startsWith("drop-shadow(")) {
    const end = readBalancedGroup(remaining, "drop-shadow".length, "(", ")");
    if (end === -1 || !isCompactLayer(remaining.slice("drop-shadow(".length, end).trim())) return false;
    remaining = remaining.slice(end + 1).trimStart();
  }
  return remaining === "";
}

function hasNonCompactDropShadow(value) {
  for (const match of value.matchAll(DROP_SHADOW)) {
    const opening = match.index + match[0].length - 1;
    const end = readBalancedGroup(value, opening, "(", ")");
    if (end === -1 || !isCompactLayer(value.slice(opening + 1, end).trim())) return true;
  }
  return false;
}

function isCanonicalShadowToken(value) {
  return SHADOW_REFERENCE.test(value) ||
    (value.startsWith("drop-shadow(") && isCompactFilter(value)) ||
    splitTopLevelCommas(value, { preserveEmpty: true }).every(isCompactLayer);
}

function isComponentShadow(value, selector) {
  if (value === "none" || value === "var(--segmented-selected-shadow)") return true;
  return splitTopLevelCommas(value, { preserveEmpty: true }).every((layer) =>
    SHADOW_REFERENCE.test(layer) || (FOCUS_SHADOW.test(layer) && allowsFocus(selector))
  );
}

function auditSurfaceRules(rel, rules, violations) {
  for (const rule of rules) {
    const selectors = splitTopLevelCommas(rule.prelude).map((selector) => selector.replace(/\s+/g, " "));
    const { hasForcedColors } = analyzeMediaChain(rule.mediaChain);

    for (const { prop, cleanVal } of parseDeclarations(rule.body)) {
      const property = decodeCssEscapes(prop).toLowerCase().replace(/^-(?:webkit|moz)-/, "");
      const value = decodeCssEscapes(cleanVal).replace(/\s+/g, " ");
      const flag = (where) => violations.push(`${rel} [no-frames] ${property}: ${value} on ${where}`);

      if (SHADOW_TOKEN.test(property) && !isCanonicalShadowToken(value)) {
        flag(rule.prelude);
      } else if ((property.startsWith("--") || property === "filter" || property === "backdrop-filter") &&
        hasNonCompactDropShadow(value)) {
        // Audit custom-property definitions wherever they are declared, and fallbacks at their use sites.
        flag(rule.prelude);
      }
      for (const selector of selectors) {
        if (property === "box-shadow" && !isComponentShadow(value, selector)) flag(selector);
        if (OUTLINE.test(property) && !RESET.test(value) &&
          !(allowsFocus(selector) && isFocusOutline(property, value, hasForcedColors))) flag(selector);
        if (BORDER.test(property) && !RESET.test(value) && !allowsBorder(property, value, selector) &&
          !(hasForcedColors && SYSTEM_COLOR.test(value))) flag(selector);
      }
    }
  }
}

export function auditNoFramesRules(rel, rules, violations) {
  auditSurfaceRules(rel, rules, violations);

  for (const { prelude, body } of rules.keyframes) {
    auditSurfaceRules(`${rel} ${prelude}`, parseCssRulesRecursive(body), violations);
  }

  for (const { name, body } of rules.propertyRules) {
    for (const { prop, cleanVal } of parseDeclarations(body)) {
      if (prop !== "initial-value") continue;
      const value = decodeCssEscapes(cleanVal).replace(/\s+/g, " ");
      if (SHADOW_TOKEN.test(name) ? !isCanonicalShadowToken(value) : hasNonCompactDropShadow(value)) {
        violations.push(`${rel} [no-frames] @property ${name} initial-value: ${cleanVal}`);
      }
    }
  }
}

export function auditNoFramesCss(raw, rel = "inline.css") {
  const violations = [];
  auditNoFramesRules(rel, parseCssRulesRecursive(stripCommentsAndDataUris(raw)), violations);
  return violations;
}
