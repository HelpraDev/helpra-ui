import { parseDeclarations, parseThemeTokens, splitTopLevelCommas } from "./parse.mjs";
import { SHADOWED_PARENT_CHILD_PAIRS } from "./surface-pairs.mjs";

const REQUIRED_TOKENS = [
  "--works-primary-bg", "--works-primary-ink", "--selectable-selected-bg",
  "--badge-neutral-bg", "--badge-accent-bg", "--badge-info-bg",
  "--badge-success-bg", "--badge-warning-bg", "--badge-danger-bg",
  "--diff-del-bg", "--diff-add-bg", "--switch-off-border",
  "--composer-attachment-bg", "--shadow-lift", "--focus-ring"
];

export function resolveHexToken(map, name, depth = 0) {
  if (depth > 8) return null;
  const val = map.get(name);
  if (!val) return null;
  if (/^#[0-9a-fA-F]{6}$/.test(val)) return val.toLowerCase();
  const ref = /^var\(\s*(--[a-zA-Z0-9_-]+)\s*\)$/.exec(val);
  if (ref) return resolveHexToken(map, ref[1], depth + 1);
  return null;
}

function hexToRgb(hex) {
  return [Number.parseInt(hex.slice(1, 3), 16), Number.parseInt(hex.slice(3, 5), 16), Number.parseInt(hex.slice(5, 7), 16)];
}

export function maxRgbDelta(hexA, hexB) {
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  return Math.max(Math.abs(r1 - r2), Math.abs(g1 - g2), Math.abs(b1 - b2));
}

function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(hexA, hexB) {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

const standardOverlayHosts = ["--bg", "--window", "--panel", "--card-bg"];
const overlaySurfaces = {
  light: [
    { surfaceToken: "--action-menu-surface", hosts: standardOverlayHosts, canonical: "--card-in" },
    { surfaceToken: "--action-menu-on-card-in", hosts: ["--card-in"], canonical: "--card-bg" }
  ],
  dark: [
    { surfaceToken: "--action-menu-surface", hosts: [...standardOverlayHosts, "--panel-strong", "--card-in"] }
  ]
};

function auditOverlaySurface(rel, theme, tokens, violations, { surfaceToken, hosts, canonical }) {
  const overlay = resolveHexToken(tokens, surfaceToken);
  if (canonical && overlay !== resolveHexToken(tokens, canonical)) {
    violations.push(`${rel} [token-canon] ${theme} ${surfaceToken} must use the tone of ${canonical}`);
  }
  for (const host of hosts) {
    const color = resolveHexToken(tokens, host);
    if (!overlay || !color || maxRgbDelta(overlay, color) < 8) {
      violations.push(`${rel} [shadow-on-same-bg:overlay] ${theme} ${surfaceToken} (${overlay}) vs ${host} (${color}) must differ by at least 8 RGB steps`);
    }
  }
  for (const ink of ["--ink", "--action-menu-muted-ink", "--action-menu-danger-ink"]) {
    const color = resolveHexToken(tokens, ink);
    if (!overlay || !color || contrastRatio(overlay, color) < 4.5) {
      violations.push(`${rel} [wcag-overlay-contrast] ${theme} ${ink} (${color}) vs ${surfaceToken} (${overlay}) < 4.5`);
    }
  }
}

export function auditTokenFile(rel, tokensCleaned, violations) {
  if (Array.from(tokensCleaned.matchAll(/--hw-[a-z0-9-]+/gi), (match) => match[0]).some((name) => name !== "--hw-green")) {
    violations.push(`${rel} [token-canon] --hw-green is the only shared widget token`);
  }
  if (!tokensCleaned.includes('[data-theme="light"]') || !tokensCleaned.includes('[data-theme="dark"]')) {
    violations.push(`${rel} [token-canon] Must declare both light and dark themes`);
  }
  for (const requiredToken of REQUIRED_TOKENS) {
    if (!tokensCleaned.includes(`${requiredToken}:`)) {
      violations.push(`${rel} [token-canon] Missing required token ${requiredToken}`);
    }
  }

  const lightTokens = parseThemeTokens(tokensCleaned, '[data-theme="light"]');
  const darkTokens = parseThemeTokens(tokensCleaned, '[data-theme="dark"]');

  for (const [themeName, map] of [
    ["light", lightTokens],
    ["dark", darkTokens]
  ]) {
    for (const surface of overlaySurfaces[themeName]) {
      auditOverlaySurface(rel, themeName, map, violations, surface);
    }
    const shadowLift = (map.get("--shadow-lift") ?? "").trim();
    if (!shadowLift || /^(?:none|0|initial|unset|revert|revert-layer)$/i.test(shadowLift)) {
      violations.push(`${rel} [token-canon] ${themeName} --shadow-lift must define a non-empty shadow value`);
    }
    const focusRing = resolveHexToken(map, "--focus-ring");
    if (!focusRing) {
      violations.push(`${rel} [token-canon] ${themeName} --focus-ring must resolve to a valid hex color`);
    }
    if (!map.get("--field-focus-ring")) {
      violations.push(`${rel} [token-canon] ${themeName} --field-focus-ring must define a color`);
    }
    const radiusWindow = (map.get("--radius-window") ?? "").trim();
    if (radiusWindow !== "17px") {
      violations.push(`${rel} [token-canon] ${themeName} --radius-window must be strictly 17px (got "${radiusWindow}")`);
    }
    const errorInk = resolveHexToken(map, "--text-error-card");
    for (const surface of ["--window", "--card-bg", "--panel-strong", "--card-in"]) {
      const surfaceHex = resolveHexToken(map, surface);
      if (!errorInk || !surfaceHex || contrastRatio(errorInk, surfaceHex) < 4.5) {
        violations.push(`${rel} [wcag-error-contrast] ${themeName} --text-error-card (${errorInk}) vs ${surface} (${surfaceHex}) < 4.5`);
      }
    }
    const checkboxBorder = resolveHexToken(map, "--switch-off-border");
    for (const surface of ["--segmented-track-bg", "--window", "--card-bg", "--card-in"]) {
      const surfaceHex = resolveHexToken(map, surface);
      if (!checkboxBorder || !surfaceHex) {
        violations.push(`${rel} [wcag-checkbox-contrast] Unresolved ${themeName} --switch-off-border or ${surface}`);
        continue;
      }
      const ratio = contrastRatio(checkboxBorder, surfaceHex);
      if (ratio < 3.0) {
        violations.push(
          `${rel} [wcag-checkbox-contrast] ${themeName} --switch-off-border (${checkboxBorder}) vs ${surface} (${surfaceHex}) contrast=${ratio.toFixed(2)} < 3.0`
        );
      }
    }
  }

  return { darkTokens, lightTokens };
}

export function auditCompoundShadowRules(rel, rules, lightMap, darkMap, violations) {
  const baseBgByClass = new Map();
  const baseShadowLiftClasses = new Set();

  for (const rule of rules) {
    const decls = parseDeclarations(rule.body);
    let bgToken = null;
    let hasLift = false;
    for (const { prop, val } of decls) {
      if (prop === "background" || prop === "background-color") {
        const m = /^var\(\s*(--[a-zA-Z0-9_-]+)\s*\)$/.exec(val);
        if (m) bgToken = m[1];
      }
      if (prop === "box-shadow" && val.includes("var(--shadow-lift)")) {
        hasLift = true;
      }
    }
    for (const sel of splitTopLevelCommas(rule.prelude)) {
      const simpleClass = /^\.([a-zA-Z0-9_-]+)(?::not\([^)]+\))*$/.exec(sel.trim());
      if (!simpleClass) continue;
      const cls = `.${simpleClass[1]}`;
      if (bgToken) baseBgByClass.set(cls, bgToken);
      if (hasLift) baseShadowLiftClasses.add(cls);
    }
  }

  for (const rule of rules) {
    const decls = parseDeclarations(rule.body);
    let ruleBgToken = null;
    let setsShadowLift = false;
    let clearsShadow = false;
    for (const { prop, val } of decls) {
      if (prop === "background" || prop === "background-color") {
        const m = /^var\(\s*(--[a-zA-Z0-9_-]+)\s*\)$/.exec(val);
        if (m) ruleBgToken = m[1];
      }
      if (prop === "box-shadow") {
        if (/^none\b/i.test(val)) clearsShadow = true;
        else if (val.includes("var(--shadow-lift)")) setsShadowLift = true;
      }
    }
    if (clearsShadow) continue;

    for (const rawSel of splitTopLevelCommas(rule.prelude)) {
      const sel = rawSel.replace(/\s*>\s*/g, " ").replace(/\s+/g, " ").trim();
      let paren = 0;
      let bracket = 0;
      let lastSpace = -1;
      for (let i = 0; i < sel.length; i += 1) {
        const ch = sel[i];
        if (ch === "(") paren += 1;
        else if (ch === ")") paren = Math.max(0, paren - 1);
        else if (ch === "[") bracket += 1;
        else if (ch === "]") bracket = Math.max(0, bracket - 1);
        else if (ch === " " && paren === 0 && bracket === 0) lastSpace = i;
      }
      if (lastSpace === -1) continue;

      const ancestorPart = sel.slice(0, lastSpace).trim();
      let nearestAncestorStart = -1;
      let ap = 0;
      let ab = 0;
      for (let i = 0; i < ancestorPart.length; i += 1) {
        const ch = ancestorPart[i];
        if (ch === "(") ap += 1;
        else if (ch === ")") ap = Math.max(0, ap - 1);
        else if (ch === "[") ab += 1;
        else if (ch === "]") ab = Math.max(0, ab - 1);
        else if (ch === " " && ap === 0 && ab === 0) nearestAncestorStart = i;
      }
      const nearestAncestorPart = nearestAncestorStart === -1 ? ancestorPart : ancestorPart.slice(nearestAncestorStart + 1).trim();
      const childPart = sel.slice(lastSpace + 1).trim();
      const childClassMatch = /^\.([a-zA-Z0-9_-]+)/.exec(childPart);
      if (!childClassMatch) continue;
      const childClass = `.${childClassMatch[1]}`;

      const childHasShadow = setsShadowLift || baseShadowLiftClasses.has(childClass);
      if (!childHasShadow) continue;

      const parentClasses = Array.from(nearestAncestorPart.matchAll(/\.([a-zA-Z0-9_-]+)/g), (m) => `.${m[1]}`);
      for (const parentClass of parentClasses) {
        if (parentClass === childClass) continue;
        const parentBgToken = baseBgByClass.get(parentClass);
        const childBgToken = ruleBgToken ?? baseBgByClass.get(childClass);
        if (!parentBgToken || !childBgToken) continue;

        for (const [themeName, map] of [
          ["light", lightMap],
          ["dark", darkMap]
        ]) {
          const pHex = resolveHexToken(map, parentBgToken);
          const cHex = resolveHexToken(map, childBgToken);
          if (!pHex || !cHex) continue;
          const delta = maxRgbDelta(pHex, cHex);
          if (delta < 8) {
            violations.push(
              `${rel} [shadow-on-same-bg:compound] "${rawSel}" (${themeName}) parent ${parentClass}(${parentBgToken}=${pHex}) vs child ${childClass}(${childBgToken}=${cHex}) RGB delta=${delta} < 8`
            );
          }
        }
      }
    }
  }
}

function parseBgVarRef(val) {
  const simple = /^var\(\s*(--[a-zA-Z0-9_-]+)\s*\)$/.exec(val);
  if (simple) return { fallback: null, token: simple[1] };
  const withFallback = /^var\(\s*(--[a-zA-Z0-9_-]+)\s*,\s*var\(\s*(--[a-zA-Z0-9_-]+)\s*\)\s*\)$/.exec(val);
  if (withFallback) return { fallback: withFallback[2], token: withFallback[1] };
  return null;
}

function extractCustomPropForSelector(rules, exactSelector, propName) {
  let ref = null;
  for (const rule of rules) {
    const sels = splitTopLevelCommas(rule.prelude).map((s) => s.replace(/\s+/g, " ").trim());
    if (!sels.includes(exactSelector)) continue;
    for (const { prop, val } of parseDeclarations(rule.body)) {
      if (prop !== propName) continue;
      const parsed = parseBgVarRef(val);
      if (parsed) ref = parsed;
    }
  }
  return ref;
}

function extractBgRefForSelector(rules, exactSelector) {
  let ref = null;
  for (const rule of rules) {
    const sels = splitTopLevelCommas(rule.prelude).map((s) => s.replace(/\s+/g, " ").trim());
    if (!sels.includes(exactSelector)) continue;
    for (const { prop, val } of parseDeclarations(rule.body)) {
      if (prop === "background" || prop === "background-color") {
        const parsed = parseBgVarRef(val);
        if (parsed) ref = parsed;
      }
    }
  }
  return ref;
}

function resolveThemeTokenRef(ref, lightMap, darkMap) {
  if (!ref) return null;
  if (lightMap.has(ref.token) || darkMap.has(ref.token)) return ref.token;
  return ref.fallback ?? null;
}

function extractNestedBgOverride(rules, parentClass, childClass) {
  let token = null;
  for (const rule of rules) {
    const sels = splitTopLevelCommas(rule.prelude);
    const matchesNested = sels.some(
      (sel) => sel.includes(parentClass) && sel.includes(childClass) && sel.indexOf(parentClass) < sel.indexOf(childClass)
    );
    if (!matchesNested) continue;
    for (const { prop, val } of parseDeclarations(rule.body)) {
      if (prop === "background" || prop === "background-color") {
        const ref = parseBgVarRef(val);
        if (ref) token = ref.token;
      }
    }
  }
  return token;
}

export function auditShadowedParentChildMatrix(allSrcRules, lightMap, darkMap, violations) {
  for (const { parent, child, label } of SHADOWED_PARENT_CHILD_PAIRS) {
    const parentToken = resolveThemeTokenRef(extractBgRefForSelector(allSrcRules, parent), lightMap, darkMap);
    const nestedToken = extractNestedBgOverride(allSrcRules, parent, child);
    const childRef = nestedToken ? { fallback: null, token: nestedToken } : extractBgRefForSelector(allSrcRules, child);
    let childToken = childRef?.token ?? null;
    if (childToken && !lightMap.has(childToken) && !darkMap.has(childToken)) {
      const inheritedRef = extractCustomPropForSelector(allSrcRules, parent, childToken);
      childToken = resolveThemeTokenRef(inheritedRef, lightMap, darkMap) ?? childRef?.fallback ?? null;
    }
    const pairName = `${parent} > ${label ?? child}`;
    if (!parentToken || !childToken) {
      violations.push(
        `shadow-on-same-bg: could not resolve background tokens for ${pairName} (parent=${parentToken}, child=${childToken})`
      );
      continue;
    }
    for (const [themeName, map] of [
      ["light", lightMap],
      ["dark", darkMap]
    ]) {
      const parentHex = resolveHexToken(map, parentToken);
      const childHex = resolveHexToken(map, childToken);
      if (!parentHex || !childHex) {
        violations.push(`shadow-on-same-bg: unresolved hex for ${pairName} (${themeName}): ${parentToken}/${childToken}`);
        continue;
      }
      const delta = maxRgbDelta(parentHex, childHex);
      if (delta < 8) {
        violations.push(
          `shadow-on-same-bg: ${pairName} (${themeName}) ${parentToken}(${parentHex}) vs ${childToken}(${childHex}) RGB delta=${delta} < 8`
        );
      }
    }
  }
}
