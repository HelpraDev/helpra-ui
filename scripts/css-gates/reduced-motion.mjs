import { resolveEffectiveAnimation } from "./animation-value.mjs";
import { collapseWhitespaceOutsideQuotes } from "./at-rules.mjs";
import {
  analyzeMediaChain,
  isSubset,
  parseDeclarations,
  splitSelectorCombinators,
  splitTopLevelCommas
} from "./parse.mjs";

const LEGACY_PSEUDO_ELEMENT_RE = /^:(?:before|after|first-line|first-letter)$/i;

function isPseudoElementToken(tok) {
  return tok.startsWith("::") || LEGACY_PSEUDO_ELEMENT_RE.test(tok);
}

function normalizePseudoElement(tok) {
  const lower = tok.toLowerCase();
  return lower.startsWith("::") ? lower : `:${lower}`;
}

export function computeSpecificity(selector) {
  let clean = selector
    .replace(/:where\([^)]*\)/g, "")
    .replace(/(^|[^:]):(before|after|first-line|first-letter)\b/gi, "$1::$2");
  clean = clean.replace(/:(?:is|not|has)\(/g, " ").replace(/\)/g, " ");
  const ids = (clean.match(/#[a-zA-Z0-9_-]+/g) ?? []).length;
  const attrs = (clean.match(/\[[^\]]+\]/g) ?? []).length;
  const classes = (clean.match(/\.[a-zA-Z0-9_-]+/g) ?? []).length;
  const pseudoElements = (clean.match(/::[a-zA-Z0-9_-]+/g) ?? []).length;
  const withoutPseudoElements = clean.replace(/::[a-zA-Z0-9_-]+/g, "");
  const pseudoClasses = (withoutPseudoElements.match(/:[a-zA-Z0-9_-]+/g) ?? []).length;
  const withoutComplex = withoutPseudoElements
    .replace(/#[a-zA-Z0-9_-]+/g, " ")
    .replace(/\[[^\]]+\]/g, " ")
    .replace(/\.[a-zA-Z0-9_-]+/g, " ")
    .replace(/:[a-zA-Z0-9_-]+/g, " ");
  const tags = (withoutComplex.match(/\b[a-zA-Z][a-zA-Z0-9_-]*\b/g) ?? []).length;
  return [ids, classes + attrs + pseudoClasses, tags + pseudoElements];
}

function compareSpecificity(a, b) {
  for (let i = 0; i < 3; i += 1) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

function arraysEqual(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Compares two decoded hierarchical `@layer` paths per CSS Cascade Level 5 using tree nodes
 * (supporting both string layer names and unique `Symbol()` anonymous layer identities):
 * - Returns `0` for identical paths.
 * - Returns `+1` / `-1` when unlayered vs layered, parent vs child sublayer, or both diverging siblings
 *   were unconditionally registered with zero conditional tainting.
 * - Returns `null` when sibling ordering is conditional/unknown.
 */
function compareLayerPathsPartialOrder(aEntry, bEntry, important) {
  const aPath = aEntry.layerPath;
  const bPath = bEntry.layerPath;
  const minLen = Math.min(aPath.length, bPath.length);
  let node = aEntry.layerRoot;

  for (let i = 0; i < minLen; i += 1) {
    if (aPath[i] === bPath[i]) {
      node = node?.children.get(aPath[i]);
      continue;
    }
    const aSeg = aPath[i];
    const bSeg = bPath[i];
    if (!node || node.tainted.has(aSeg) || node.tainted.has(bSeg)) return null;
    if (!node.order.has(aSeg) || !node.order.has(bSeg)) return null;
    const diff = node.order.get(aSeg) > node.order.get(bSeg) ? 1 : -1;
    return important ? -diff : diff;
  }

  if (aPath.length === bPath.length) return 0;
  const diff = aPath.length < bPath.length ? 1 : -1;
  return important ? -diff : diff;
}

/**
 * Sound partial-order cascade comparison between two rules:
 * - `+1` iff `a` PROVABLY strictly dominates `b`
 * - `-1` iff `b` PROVABLY strictly dominates `a`
 * - `0` iff equal
 * - `null` iff incomparable / unknown (conditional layer order or distinct `@scope` stacks).
 * Never invents proximity from `scopeChain.length` for duplicate/differently nested `@scope` blocks.
 */
function compareCascadePartialOrder(a, b) {
  if (a.important !== b.important) {
    return a.important ? 1 : -1;
  }

  const layerCmp = compareLayerPathsPartialOrder(a, b, a.important);
  if (layerCmp === null) return null;
  if (layerCmp !== 0) return layerCmp;

  const specDiff = compareSpecificity(a.specificity, b.specificity);
  if (specDiff !== 0) return specDiff > 0 ? 1 : -1;

  // CSS Cascade Level 6 `@scope` proximity:
  // Identical scope stacks -> equal scope (fall through to source order).
  // Unscoped vs scoped -> scoped beats unscoped.
  // Two non-empty but distinct scope stacks (including duplicate nested `@scope`) -> incomparable (`null`).
  if (!arraysEqual(a.scopeChain, b.scopeChain)) {
    if (a.scopeChain.length === 0 && b.scopeChain.length > 0) return -1;
    if (a.scopeChain.length > 0 && b.scopeChain.length === 0) return 1;
    return null;
  }

  if (a.ruleIndex !== b.ruleIndex) {
    return a.ruleIndex > b.ruleIndex ? 1 : -1;
  }
  return 0;
}

function tokenizeCompoundSegment(segment) {
  const tokens = new Set();
  const re = /(::[a-zA-Z0-9_-]+|:[a-zA-Z0-9_-]+(?:\([^)]*\))?|\[[^\]]+\]|#[a-zA-Z0-9_-]+|\.[a-zA-Z0-9_-]+|\*|[a-zA-Z][a-zA-Z0-9_-]*)/g;
  let consumed = "";
  for (const match of segment.matchAll(re)) {
    tokens.add(match[0]);
    consumed += match[0];
  }
  return consumed === segment ? tokens : null;
}

export function selectorProvablyCovers(candidateSel, baseSel) {
  const candNorm = collapseWhitespaceOutsideQuotes(candidateSel);
  const baseNorm = collapseWhitespaceOutsideQuotes(baseSel);
  if (candNorm === baseNorm) return true;
  if (candNorm === "*") {
    return !/(?:::|:(?:before|after|first-line|first-letter)\b)/i.test(baseNorm);
  }

  const cand = splitSelectorCombinators(candNorm);
  const base = splitSelectorCombinators(baseNorm);
  if (cand.segments.length !== base.segments.length) return false;
  for (let i = 0; i < cand.combinators.length; i += 1) {
    if (cand.combinators[i] !== base.combinators[i]) return false;
  }

  for (let i = 0; i < cand.segments.length; i += 1) {
    const cTokens = tokenizeCompoundSegment(cand.segments[i]);
    const bTokens = tokenizeCompoundSegment(base.segments[i]);
    if (cTokens === null || bTokens === null) {
      if (cand.segments[i] !== base.segments[i]) return false;
      continue;
    }
    const basePseudos = Array.from(bTokens).filter(isPseudoElementToken).map(normalizePseudoElement);
    const candPseudos = Array.from(cTokens).filter(isPseudoElementToken).map(normalizePseudoElement);
    if (basePseudos.length !== candPseudos.length || basePseudos.some((p) => !candPseudos.includes(p))) {
      return false;
    }
    if (cTokens.size === 1 && cTokens.has("*")) continue;
    for (const tok of cTokens) {
      if (tok === "*" || isPseudoElementToken(tok)) continue;
      if (!bTokens.has(tok)) return false;
    }
  }
  return true;
}

function mediaTypeCovers(candType, baseType) {
  if (candType === "all") return true;
  return candType === baseType;
}

function mediaTypesCompatible(typeA, typeB) {
  if (typeA === "all" || typeB === "all") return true;
  if (typeA === "opaque" || typeB === "opaque") return true;
  return typeA === typeB;
}

function candidateCoversMediaBranch(candMediaInfo, baseBranch) {
  return candMediaInfo.activeUnderReduceBranches.some(
    (candBranch) =>
      mediaTypeCovers(candBranch.mediaType, baseBranch.mediaType) &&
      isSubset(candBranch.otherConditions, baseBranch.otherConditions)
  );
}

function activeRuleMayOverlapBranch(otherEntry, baseEntry, baseBranch) {
  const mediaOverlaps = otherEntry.mediaInfo.activeUnderReduceBranches.some((otherBranch) =>
    mediaTypesCompatible(otherBranch.mediaType, baseBranch.mediaType)
  );
  if (!mediaOverlaps) return false;
  return (
    selectorProvablyCovers(otherEntry.selector, baseEntry.selector) ||
    selectorProvablyCovers(baseEntry.selector, otherEntry.selector)
  );
}

export function auditReducedMotionRules(rel, allRules, targetViolations) {
  const activeEntries = [];
  allRules.forEach((rule, ruleIndex) => {
    const mediaInfo = analyzeMediaChain(rule.mediaChain);
    if (mediaInfo.allBranchesNoPref) return;
    const effective = resolveEffectiveAnimation(parseDeclarations(rule.body));
    if (effective === null) return;
    const conditionChain = rule.conditionChain ?? [];
    const atConditions = new Set(conditionChain);
    const scopeChain = conditionChain.filter((c) => c.startsWith("@scope"));
    const layerPath = rule.layerPath ?? [];
    for (const rawSel of splitTopLevelCommas(rule.prelude)) {
      const selector = collapseWhitespaceOutsideQuotes(rawSel);
      activeEntries.push({
        atConditions,
        important: effective.important,
        isNone: effective.isNone,
        layerPath,
        layerRoot: rule.layerRoot,
        mediaChain: rule.mediaChain,
        mediaInfo,
        ruleIndex,
        scopeChain,
        selector,
        specificity: computeSpecificity(selector)
      });
    }
  });

  const disableEntries = activeEntries.filter((e) => e.isNone);
  const motionEntries = activeEntries.filter((e) => !e.isNone);

  // First pass: determine which active rules have a valid reduce disable strictly dominating themselves
  // on every active-under-reduce branch (so `.probe:hover` with its own valid disable doesn't block `.probe`).
  const selfCoveredMotion = new Set();
  for (const entry of motionEntries) {
    const allSelfCovered = entry.mediaInfo.activeUnderReduceBranches.every((branch) =>
      disableEntries.some(
        (disable) =>
          candidateCoversMediaBranch(disable.mediaInfo, branch) &&
          isSubset(disable.atConditions, entry.atConditions) &&
          selectorProvablyCovers(disable.selector, entry.selector) &&
          compareCascadePartialOrder(disable, entry) === 1
      )
    );
    if (allSelfCovered) {
      selfCoveredMotion.add(entry);
    }
  }

  for (const baseEntry of motionEntries) {
    let allBranchesCovered = true;

    for (const baseBranch of baseEntry.mediaInfo.activeUnderReduceBranches) {
      const competingMotions = motionEntries.filter(
        (m) =>
          m !== baseEntry &&
          !selfCoveredMotion.has(m) &&
          activeRuleMayOverlapBranch(m, baseEntry, baseBranch)
      );

      // Sound partial-order dominance: baseEntry is covered on baseBranch ONLY IF there exists
      // a provably applicable disable rule D that strictly dominates baseEntry AND strictly dominates
      // every uncovered overlapping active-motion rule M (incomparable/unknown -> NOT dominated).
      const hasDominatingDisable = disableEntries.some((disable) => {
        if (!candidateCoversMediaBranch(disable.mediaInfo, baseBranch)) return false;
        if (!isSubset(disable.atConditions, baseEntry.atConditions)) return false;
        if (!selectorProvablyCovers(disable.selector, baseEntry.selector)) return false;
        if (compareCascadePartialOrder(disable, baseEntry) !== 1) return false;
        for (const comp of competingMotions) {
          if (compareCascadePartialOrder(disable, comp) !== 1) return false;
        }
        return true;
      });

      if (!hasDominatingDisable) {
        allBranchesCovered = false;
        break;
      }
    }

    if (!allBranchesCovered) {
      const scopeLabel =
        baseEntry.mediaChain.length > 0 ? ` inside ${baseEntry.mediaChain.join(" -> ")}` : "";
      targetViolations.push(
        `${rel} [prefers-reduced-motion] animated selector "${baseEntry.selector}"${scopeLabel} resolves to an active animation under prefers-reduced-motion: reduce`
      );
    }
  }
}
