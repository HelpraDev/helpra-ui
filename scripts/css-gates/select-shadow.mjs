import { collapseWhitespaceOutsideQuotes } from "./at-rules.mjs";
import { analyzeMediaChain, parseDeclarations } from "./parse.mjs";
import {
  attrSelectorMatchesClassNames,
  expandSubjectBranches,
  isBranchDisabled,
  isNotDisabledOnlyToken,
  parseAttrSelector,
  splitSelectorCombinators,
  tokenizeCompoundSelector
} from "./selectors.mjs";
import { resolveControlShadowDeclarations } from "./shadow-values.mjs";
import { decodeCssEscapes, splitTopLevelCommas } from "./syntax.mjs";

export const CANONICAL_SELECT_CONTROLS = [
  "helpra-select__control",
  "helpra-slice-menu__trigger",
  "helpra-action-menu__trigger--select"
];

const SHARED_BUTTON_TRIGGER_CLASS = "helpra-action-menu__trigger";
const BUTTON_CANONICAL_CONTROLS = ["helpra-slice-menu__trigger", "helpra-action-menu__trigger--select"];
const FIELD_FOCUS_RING = "--field-focus-ring";
const FORBIDDEN_COMPONENT_TOKENS = new Set(["--shadow-lift", "--focus-ring", FIELD_FOCUS_RING]);
const FORBIDDEN_AT_PROPERTY_TOKENS = new Set([
  ...FORBIDDEN_COMPONENT_TOKENS, "--helpra-select-bg", "--helpra-button-bg", "--helpra-button-hover-bg",
  "--helpra-attachment-bg", "--helpra-attachment-control-bg", "--helpra-table-card-bg", "--helpra-table-card-control-bg",
  "--helpra-chip-bg", "--helpra-choice-card-bg", "--helpra-floating-panel-bg", "--helpra-floating-panel-control-bg",
  "--helpra-floating-strong-bg", "--helpra-floating-control-bg"
]);
const NON_MATCHING_INPUT_TYPES = new Set(
  "checkbox color date datetime-local email file hidden image month number password radio range reset search submit tel text time url week".split(
    " "
  )
);
const SURFACE_STYLING_PROPS = new Set([
  "background",
  "background-color",
  "appearance",
  "-webkit-appearance",
  "border",
  "border-color",
  "border-width"
]);

function matchesCanonicalSelectClassName(className) {
  for (const canonical of CANONICAL_SELECT_CONTROLS) {
    if (className === canonical || className.startsWith(`${canonical}--`)) {
      return canonical;
    }
  }
  return null;
}

function collectNotExcludedControls(tok, excludedControls) {
  if (tok.kind !== "pseudo-class" || tok.name !== "not" || !tok.args) return;
  for (const part of splitTopLevelCommas(tok.args)) {
    const segs = splitSelectorCombinators(collapseWhitespaceOutsideQuotes(part)).segments;
    if (segs.length !== 1) continue;
    const innerTokens = tokenizeCompoundSelector(segs[0]);
    if (!innerTokens || innerTokens.length !== 1) continue;
    const single = innerTokens[0];
    if (single.kind === "class") {
      const canonical = matchesCanonicalSelectClassName(single.name);
      if (canonical) excludedControls.add(canonical);
      else if (single.name === SHARED_BUTTON_TRIGGER_CLASS) {
        excludedControls.add("helpra-action-menu__trigger--select");
      }
    } else if (single.kind === "type") {
      if (single.name === "select") excludedControls.add("helpra-select__control");
      else if (single.name === "button") {
        for (const ctrl of BUTTON_CANONICAL_CONTROLS) excludedControls.add(ctrl);
      }
    } else if (single.kind === "attr") {
      for (const ctrl of CANONICAL_SELECT_CONTROLS) {
        if (attrSelectorMatchesClassNames(single.raw, [ctrl])) excludedControls.add(ctrl);
      }
    }
  }
}

function classifyBranch(branchTokens) {
  let targetsSelectControl = false;
  let targetsRawSelect = false;
  let targetsButtonType = false;
  let matchesSharedTrigger = false;
  let hasRestrictingClass = false;
  let hasRestrictingId = false;
  let hasRestrictingAttr = false;
  let hasNonSelectType = false;
  let hasRootOrHost = false;
  let hasFocusVisible = false;
  const excludedControls = new Set();

  for (const tok of branchTokens) {
    if (tok.kind === "class") {
      if (matchesCanonicalSelectClassName(tok.name) !== null) {
        targetsSelectControl = true;
      } else if (tok.name === SHARED_BUTTON_TRIGGER_CLASS) {
        matchesSharedTrigger = true;
      } else {
        hasRestrictingClass = true;
      }
    } else if (tok.kind === "id") {
      hasRestrictingId = true;
    } else if (tok.kind === "attr") {
      const attr = parseAttrSelector(tok.raw);
      if (attr?.name === "class") {
        if (attrSelectorMatchesClassNames(tok.raw, CANONICAL_SELECT_CONTROLS)) {
          targetsSelectControl = true;
        } else if (attrSelectorMatchesClassNames(tok.raw, [SHARED_BUTTON_TRIGGER_CLASS])) {
          matchesSharedTrigger = true;
        } else if (attr.op !== null) {
          hasRestrictingClass = true;
        }
      } else if (attr?.name === "type" && attr.op === "=" && NON_MATCHING_INPUT_TYPES.has(attr.val.toLowerCase())) {
        hasRestrictingAttr = true;
      }
    } else if (tok.kind === "type") {
      if (tok.name === "select") targetsRawSelect = true;
      else if (tok.name === "button") targetsButtonType = true;
      else hasNonSelectType = true;
    } else if (tok.kind === "pseudo-class") {
      if (tok.name === "focus-visible" && tok.args === null) {
        hasFocusVisible = true;
      } else if (tok.name === "root" || tok.name === "host" || tok.name === "host-context") {
        hasRootOrHost = true;
      } else if (tok.name === "not") {
        collectNotExcludedControls(tok, excludedControls);
      }
    }
  }

  let targetsGenericControl = false;
  if (!hasRestrictingId && !hasRestrictingClass && !hasRestrictingAttr && !hasNonSelectType && !hasRootOrHost) {
    let potentialControls = CANONICAL_SELECT_CONTROLS;
    if (matchesSharedTrigger) {
      potentialControls = targetsRawSelect ? [] : ["helpra-action-menu__trigger--select"];
    } else if (targetsButtonType && targetsRawSelect) {
      potentialControls = [];
    } else if (targetsButtonType) {
      potentialControls = BUTTON_CANONICAL_CONTROLS;
    } else if (targetsRawSelect) {
      potentialControls = ["helpra-select__control"];
    }
    targetsGenericControl = potentialControls.some((ctrl) => !excludedControls.has(ctrl));
  }

  return {
    hasFocusVisible,
    isDisabled: isBranchDisabled(branchTokens),
    targetsGenericControl,
    targetsRawSelect,
    targetsSelectControl
  };
}

function isCanonicalBaseBranchFor(branchTokens, controlClass) {
  let hasExactControl = false;
  for (const tok of branchTokens) {
    if (tok.kind === "class" && tok.name === controlClass) {
      hasExactControl = true;
      continue;
    }
    if (tok.kind === "type" && (tok.name === "select" || tok.name === "button")) continue;
    if (tok.kind === "universal") continue;
    if (isNotDisabledOnlyToken(tok)) continue;
    return false;
  }
  return hasExactControl;
}

function isCanonicalFocusVisibleBranchFor(branchTokens, controlClass) {
  let hasExactControl = false;
  let hasFocusVisible = false;
  for (const tok of branchTokens) {
    if (tok.kind === "class" && tok.name === controlClass) {
      hasExactControl = true;
      continue;
    }
    if (tok.kind === "pseudo-class" && tok.name === "focus-visible" && tok.args === null) {
      hasFocusVisible = true;
      continue;
    }
    if (tok.kind === "type" && (tok.name === "select" || tok.name === "button")) continue;
    if (tok.kind === "universal") continue;
    if (isNotDisabledOnlyToken(tok)) continue;
    return false;
  }
  return hasExactControl && hasFocusVisible;
}

/**
 * Enforces the Helpra DS canonical shadow and focus-ring invariants for all dropdown selection triggers:
 * `.helpra-select__control`, `.helpra-slice-menu__trigger`, and `.helpra-action-menu__trigger--select`.
 */
export function auditSelectShadowRules(
  rel,
  rules,
  violations,
  { requireBaseRule = true, requiredControls = CANONICAL_SELECT_CONTROLS } = {}
) {
  const baseLiftSatisfied = new Set();
  const focusVisibleSatisfied = new Set();

  // 0. Forbid @property registration for protected canonical tokens outside tokens*.css.
  for (const propRule of rules.propertyRules ?? []) {
    if (FORBIDDEN_AT_PROPERTY_TOKENS.has(propRule.name)) {
      violations.push(
        `${rel} [select-canonical-shadow] component CSS must not register @property for canonical ${propRule.name} token outside tokens*.css`
      );
    }
  }

  for (const rule of rules) {
    const decls = parseDeclarations(rule.body);

    // 1. Forbid overriding canonical lift and focus tokens anywhere in component CSS.
    for (const decl of decls) {
      const prop = decodeCssEscapes(decl.prop);
      if (FORBIDDEN_COMPONENT_TOKENS.has(prop)) {
        violations.push(
          `${rel} [select-canonical-shadow] component CSS selector "${rule.prelude.trim()}" must not override canonical ${prop} token`
        );
      }
    }

    const mediaInfo = analyzeMediaChain(rule.mediaChain);
    if (mediaInfo.hasForcedColors) continue;

    const { effective, hasImportant, kind } = resolveControlShadowDeclarations(decls, FIELD_FOCUS_RING);
    const stylesSurface = decls.some((d) => SURFACE_STYLING_PROPS.has(decodeCssEscapes(d.prop).toLowerCase()));
    const isUnconditional = rule.mediaChain.length === 0 && (rule.conditionChain ?? []).length === 0;

    for (const rawSel of splitTopLevelCommas(rule.prelude)) {
      const normalized = collapseWhitespaceOutsideQuotes(rawSel);
      const { segments } = splitSelectorCombinators(normalized);
      const subject = segments[segments.length - 1];
      if (!subject) continue;

      const branches = expandSubjectBranches(subject);
      if (branches.length === 0) continue;

      const isSingleSegment = segments.length === 1;
      if (isUnconditional && isSingleSegment && effective !== null && !hasImportant) {
        for (const controlClass of requiredControls) {
          if (
            kind === "lift" &&
            branches.some((branch) => !branch.hasCombinator && isCanonicalBaseBranchFor(branch.tokens, controlClass))
          ) {
            baseLiftSatisfied.add(controlClass);
          }
          if (
            kind === "lift+focus-ring" &&
            branches.some((branch) => !branch.hasCombinator && isCanonicalFocusVisibleBranchFor(branch.tokens, controlClass))
          ) {
            focusVisibleSatisfied.add(controlClass);
          }
        }
      }

      let reportedImportant = false;
      let reportedControlShadow = false;
      let reportedRawSelectShadow = false;
      let reportedRawSelectSurface = false;
      let reportedGenericShadow = false;

      for (const branch of branches) {
        const info = classifyBranch(branch.tokens);

        if (info.targetsSelectControl) {
          if (hasImportant && !reportedImportant) {
            reportedImportant = true;
            violations.push(
              `${rel} [select-canonical-shadow] selector "${rawSel.trim()}" must not use !important on box-shadow/all`
            );
          }
          if (effective !== null && !reportedControlShadow) {
            const expectedKind = info.isDisabled ? "none" : info.hasFocusVisible ? "lift+focus-ring" : "lift";
            if (effective.prop !== "box-shadow" || kind !== expectedKind) {
              reportedControlShadow = true;
              violations.push(
                `${rel} [select-canonical-shadow] selector "${rawSel.trim()}" must declare canonical ${expectedKind} box-shadow (got ${effective.prop}: ${effective.cleanVal})`
              );
            }
          }
        } else if (info.targetsRawSelect && !info.isDisabled) {
          if (hasImportant && !reportedImportant) {
            reportedImportant = true;
            violations.push(
              `${rel} [select-canonical-shadow] raw select selector "${rawSel.trim()}" must not use !important on box-shadow/all`
            );
          }
          if (effective !== null && !reportedRawSelectShadow) {
            const expectedKind = info.hasFocusVisible ? "lift+focus-ring" : "lift";
            if (effective.prop !== "box-shadow" || kind !== expectedKind) {
              reportedRawSelectShadow = true;
              violations.push(
                `${rel} [select-canonical-shadow] raw select selector "${rawSel.trim()}" must declare canonical ${expectedKind} box-shadow (got ${effective.prop}: ${effective.cleanVal})`
              );
            }
          } else if (stylesSurface && effective === null && !reportedRawSelectSurface) {
            reportedRawSelectSurface = true;
            violations.push(
              `${rel} [select-canonical-shadow] raw select selector "${rawSel.trim()}" styles a <select> surface without box-shadow: var(--shadow-lift)`
            );
          }
        } else if (info.targetsGenericControl && !info.isDisabled) {
          if (hasImportant && !reportedImportant) {
            reportedImportant = true;
            violations.push(
              `${rel} [select-canonical-shadow] generic selector "${rawSel.trim()}" must not use !important on box-shadow/all`
            );
          }
          if (effective !== null && !reportedGenericShadow) {
            const expectedKind = info.hasFocusVisible ? "lift+focus-ring" : "lift";
            if (effective.prop !== "box-shadow" || kind !== expectedKind) {
              reportedGenericShadow = true;
              violations.push(
                `${rel} [select-canonical-shadow] generic selector "${rawSel.trim()}" capable of matching select/button triggers must not override canonical ${expectedKind} box-shadow (got ${effective.prop}: ${effective.cleanVal})`
              );
            }
          }
        }
      }
    }
  }

  if (requireBaseRule) {
    for (const controlClass of requiredControls) {
      if (!baseLiftSatisfied.has(controlClass)) {
        violations.push(
          `${rel} [select-canonical-shadow] missing unconditional .${controlClass} rule with canonical box-shadow: var(--shadow-lift)`
        );
      }
      if (!focusVisibleSatisfied.has(controlClass)) {
        violations.push(
          `${rel} [select-canonical-shadow] missing unconditional .${controlClass}:focus-visible rule with canonical box-shadow: var(--shadow-lift), 0 0 0 1px var(${FIELD_FOCUS_RING})`
        );
      }
    }
  }
}
