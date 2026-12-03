#!/usr/bin/env node
/**
 * Automated CSS canon gate for @helpra/ui:
 * 1. no-invented-colors = 0 across all src component CSS & dynamically walked dist/*.css
 * 2. zero-deprecated-primary = 0 (no var(--primary-bg) / var(--primary-contrast))
 * 3. zero-uppercase = 0 (no text-transform: uppercase)
 * 4. no-selection-border = 0 (splits comma-separated selectors independently; catches quoted & unquoted attributes)
 * 5. Nested-depth per-animation prefers-reduced-motion audit with full CSS Syntax 3 / Animations 1 validation
 * 6. Compound descendant/child shadow-on-same-bg audit across ALL src/*.css and EVERY built dist/*.css artifact,
 *    plus WCAG 1.4.11 checkbox border contrast (>= 3.0:1) in Light & Dark and zero unresolved @import in dist/*.css
 * 7. Canonical Select shadow invariant (select-canonical-shadow): `.helpra-select__control` always carries
 *    `box-shadow: var(--shadow-lift)` (and preserves it on `:focus-visible`) with zero non-disabled shadowless overrides
 * 8. No decorative frames on surfaces and controls, including zero-offset rings encoded as shadows
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  analyzeMediaChain,
  flattenCssImports,
  isFullyTransparentFunc,
  parseCssRulesRecursive,
  parseDeclarations,
  splitTopLevelCommas,
  stripCommentsAndDataUris,
  walkCssFiles
} from "./css-gates/parse.mjs";
import { auditReducedMotionRules } from "./css-gates/reduced-motion.mjs";
import { auditNoFramesRules } from "./css-gates/no-frames.mjs";
import { auditSelectShadowRules } from "./css-gates/select-shadow.mjs";
import {
  auditCompoundShadowRules,
  auditShadowedParentChildMatrix,
  auditTokenFile
} from "./css-gates/surfaces.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, "..");
const srcDir = path.join(rootDir, "src");
const srcTokensDir = path.join(srcDir, "tokens");

const HEX_RE = /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g;
const COLOR_FN_RE = /\b(?:rgba?|hsla?)\(\s*([^)]*)\)/gi;
const DEPRECATED_PRIMARY_RE = /var\(\s*--primary-(?:bg|contrast)\b/g;
const UPPERCASE_RE = /text-transform\s*:\s*uppercase\b/gi;
const UNRESOLVED_IMPORT_RE = /@import\b/i;

const SELECTION_SELECTOR_RE =
  /(?:\.is-(?:selected|active|current|checked)\b|\[aria-(?:selected|checked|pressed|current)\s*=\s*(?:["']?(?:true|page)["']?)\]|\[data-(?:selected|active)(?:\s*=\s*["']?true["']?)?\])/;
const EXEMPT_SELECTION_SELECTOR_RE = /(?::focus-visible|\.helpra-radio-dot|\.helpra-switch)/;
const BORDER_PROP_RE =
  /^border(?:-(?:top|right|bottom|left|inline|inline-start|inline-end|block|block-start|block-end))?(?:-(?:width|style|color))?$/i;
const OUTLINE_PROP_RE = /^outline(?:-(?:width|style|color))?$/i;
const ZERO_OR_NONE_RE = /^(?:0(?:px|rem|em)?|none|hidden|transparent)$/i;
const INSET_RING_SHADOW_RE = /\binset\s+0(?:px)?\s+0(?:px)?\s+0(?:px)?\s+[1-9]/i;

const violations = [];

function checkComponentCssContent(
  rel,
  raw,
  {
    checkInventedColors = true,
    checkReducedMotionPerAnimation = true,
    checkSelectShadow = true,
    targetViolations = violations
  } = {}
) {
  const cleaned = stripCommentsAndDataUris(raw);
  const lines = cleaned.split("\n");

  lines.forEach((line, idx) => {
    const lineNo = idx + 1;
    if (checkInventedColors) {
      for (const match of line.matchAll(HEX_RE)) {
        targetViolations.push(`${rel}:${lineNo} [no-invented-colors:raw-hex] ${match[0]}`);
      }
      for (const match of line.matchAll(COLOR_FN_RE)) {
        if (isFullyTransparentFunc(match[1] ?? "")) continue;
        targetViolations.push(`${rel}:${lineNo} [no-invented-colors:raw-color-fn] ${match[0]}`);
      }
    }
    for (const match of line.matchAll(DEPRECATED_PRIMARY_RE)) {
      targetViolations.push(`${rel}:${lineNo} [zero-deprecated-primary] ${match[0]}`);
    }
    for (const match of line.matchAll(UPPERCASE_RE)) {
      targetViolations.push(`${rel}:${lineNo} [zero-uppercase] ${match[0]}`);
    }
  });

  const allRules = parseCssRulesRecursive(cleaned);
  auditNoFramesRules(rel, allRules, targetViolations);

  // Check selection-border rules across all non-forced-colors rules (at any depth)
  for (const rule of allRules) {
    const mediaInfo = analyzeMediaChain(rule.mediaChain);
    if (mediaInfo.hasForcedColors) continue;

    const individualSelectors = splitTopLevelCommas(rule.prelude);
    const matchingSelectionSelectors = individualSelectors.filter(
      (sel) => SELECTION_SELECTOR_RE.test(sel) && !EXEMPT_SELECTION_SELECTOR_RE.test(sel)
    );
    if (matchingSelectionSelectors.length === 0) continue;

    for (const { prop, val } of parseDeclarations(rule.body)) {
      for (const sel of matchingSelectionSelectors) {
        if (BORDER_PROP_RE.test(prop) && !ZERO_OR_NONE_RE.test(val)) {
          targetViolations.push(`${rel} [no-selection-border] visible ${prop}: ${val} on selector: ${sel}`);
        }
        if (OUTLINE_PROP_RE.test(prop) && !ZERO_OR_NONE_RE.test(val)) {
          targetViolations.push(`${rel} [no-selection-border] visible ${prop}: ${val} on selector: ${sel}`);
        }
        if (prop === "box-shadow" && INSET_RING_SHADOW_RE.test(val)) {
          targetViolations.push(`${rel} [no-selection-border] inset ring shadow on selector: ${sel}`);
        }
      }
    }
  }

  if (checkReducedMotionPerAnimation) {
    auditReducedMotionRules(rel, allRules, targetViolations);
  }

  if (checkSelectShadow) {
    auditSelectShadowRules(rel, allRules, targetViolations, { requireBaseRule: false });
  }

  return allRules;
}

export function auditComponentCss(raw, rel = "inline.css") {
  const localViolations = [];
  checkComponentCssContent(rel, raw, {
    checkInventedColors: true,
    checkReducedMotionPerAnimation: true,
    targetViolations: localViolations
  });
  return localViolations;
}

export function auditSelectShadowCss(raw, rel = "inline.css", options = {}) {
  const localViolations = [];
  const cleaned = stripCommentsAndDataUris(raw);
  const allRules = parseCssRulesRecursive(cleaned);
  auditSelectShadowRules(rel, allRules, localViolations, { requireBaseRule: true, ...options });
  return localViolations;
}

export function runCssGates() {
  violations.length = 0;

  // 1. Parse canonical flattened tokens.css (src + any built dist tokens.css)
  const srcTokensPath = path.join(srcTokensDir, "tokens.css");
  const srcTokensRaw = flattenCssImports(srcTokensPath, srcDir);
  const distCssFiles = walkCssFiles(path.join(rootDir, "dist"));

  const tokenSources = [{ rel: path.relative(rootDir, srcTokensPath), raw: srcTokensRaw, isSrc: true }];
  for (const distFile of distCssFiles) {
    if (path.basename(distFile) === "tokens.css") {
      tokenSources.push({ rel: path.relative(rootDir, distFile), raw: fs.readFileSync(distFile, "utf8"), isSrc: false });
    }
  }

  let resolvedLightTokens = new Map();
  let resolvedDarkTokens = new Map();

  for (const source of tokenSources) {
    const cleaned = stripCommentsAndDataUris(source.raw);
    const { darkTokens, lightTokens } = auditTokenFile(source.rel, cleaned, violations);
    if (source.isSrc) {
      resolvedLightTokens = lightTokens;
      resolvedDarkTokens = darkTokens;
    }
  }

  // 2. Check all src component CSS files + combined src cascade for compound shadows
  const srcCssFiles = walkCssFiles(srcDir);
  const componentCssFiles = srcCssFiles.filter((file) => !file.startsWith(`${srcTokensDir}${path.sep}`));

  for (const file of srcCssFiles.filter((entry) => entry.startsWith(`${srcTokensDir}${path.sep}`))) {
    const cleaned = stripCommentsAndDataUris(fs.readFileSync(file, "utf8"));
    auditNoFramesRules(path.relative(rootDir, file), parseCssRulesRecursive(cleaned), violations);
  }

  const allSrcRules = [];
  const allSrcPropertyRules = [];
  for (const file of componentCssFiles) {
    const rel = path.relative(rootDir, file);
    const rules = checkComponentCssContent(rel, fs.readFileSync(file, "utf8"), {
      checkInventedColors: true,
      checkReducedMotionPerAnimation: true,
      checkSelectShadow: false
    });
    allSrcRules.push(...rules);
    if (rules.propertyRules?.length) {
      allSrcPropertyRules.push(...rules.propertyRules);
    }
  }
  allSrcRules.propertyRules = allSrcPropertyRules;
  auditCompoundShadowRules("src/**/*.css", allSrcRules, resolvedLightTokens, resolvedDarkTokens, violations);
  auditSelectShadowRules("src/**/*.css", allSrcRules, violations, { requireBaseRule: true });

  // 3. Dynamically walk EVERY built CSS file under dist/ and verify zero unresolved @import + full gates
  for (const distFile of distCssFiles) {
    const rel = path.relative(rootDir, distFile);
    const base = path.basename(distFile);
    const raw = fs.readFileSync(distFile, "utf8");
    const cleanedForImport = stripCommentsAndDataUris(raw);
    if (UNRESOLVED_IMPORT_RE.test(cleanedForImport)) {
      violations.push(`${rel} [dist-flat-css] Built CSS artifact must not contain unresolved @import rules`);
    }
    if (base === "tokens.css") {
      auditNoFramesRules(rel, parseCssRulesRecursive(cleanedForImport), violations);
      continue;
    }

    const isBundle = base === "bundle.css";
    const tokensPrefix = srcTokensRaw.trimEnd();
    const auditSource = isBundle && raw.startsWith(tokensPrefix) ? raw.slice(tokensPrefix.length) : raw;
    if (auditSource !== raw) {
      auditNoFramesRules(rel, parseCssRulesRecursive(stripCommentsAndDataUris(tokensPrefix)), violations);
    }

    const rules = checkComponentCssContent(rel, auditSource, {
      checkInventedColors: true,
      checkReducedMotionPerAnimation: base !== "tokens-compat.css",
      checkSelectShadow: false
    });
    if (base !== "tokens-compat.css") {
      auditCompoundShadowRules(rel, rules, resolvedLightTokens, resolvedDarkTokens, violations);
      auditSelectShadowRules(rel, rules, violations, { requireBaseRule: true });
    }
  }

  // 4. Explicit known critical parent/child shadowed elevation matrix on src cascade
  auditShadowedParentChildMatrix(allSrcRules, resolvedLightTokens, resolvedDarkTokens, violations);

  if (violations.length > 0) {
    console.error(`CSS gates failed with ${violations.length} violation(s):`);
    for (const violation of violations) {
      console.error(`  - ${violation}`);
    }
    process.exit(1);
  }

  console.log(
    `CSS gates PASS: no-frames=0 no-invented-colors=0 no-selection-border=0 shadow-on-same-bg=0 select-canonical-shadow=ok nested-animation-reduced-motion=ok wcag-checkbox-contrast>=3.0 zero-deprecated-primary=0 zero-uppercase=0 (checked ${srcCssFiles.length} src CSS + ${distCssFiles.length} dist CSS files)`
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runCssGates();
}
