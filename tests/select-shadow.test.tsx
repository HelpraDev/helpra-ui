import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { ActionMenu, Card, Modal, RowCard, RowList, Select } from "../src/primitives";
import { WindowBarSliceMenu } from "../src/workspace";

const testsDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(testsDir, "..");

function readFlattenedCss(filePath: string, seen = new Set<string>()): string {
  const absPath = path.resolve(filePath);
  if (seen.has(absPath)) return "";
  seen.add(absPath);
  const dir = path.dirname(absPath);
  const raw = fs.readFileSync(absPath, "utf8");
  return raw.replace(/@import\s+["']([^"']+)["']\s*;/g, (_match, specifier: string) =>
    readFlattenedCss(path.resolve(dir, specifier), seen)
  );
}

function walkSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkSourceFiles(full));
    } else if (entry.isFile() && (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx"))) {
      results.push(full);
    }
  }
  return results.sort();
}

const ELEMENT_FACTORY_NAMES = new Set(["createElement", "jsx", "jsxs", "jsxDEV"]);

function unwrapExpression(expr: ts.Expression): ts.Expression {
  let current = expr;
  while (
    ts.isParenthesizedExpression(current) ||
    ts.isAsExpression(current) ||
    ts.isTypeAssertionExpression(current) ||
    ts.isNonNullExpression(current) ||
    ts.isSatisfiesExpression(current)
  ) {
    current = current.expression;
  }
  return current;
}

function extractStaticString(node: ts.Expression | undefined, constStrings: Map<string, string>): string | null {
  if (!node) return null;
  const expr = unwrapExpression(node);
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) {
    return expr.text;
  }
  if (ts.isIdentifier(expr)) {
    return constStrings.get(expr.text) ?? null;
  }
  return null;
}

function extractPropertyName(propName: ts.PropertyName): string | null {
  if (ts.isIdentifier(propName) || ts.isStringLiteral(propName) || ts.isNoSubstitutionTemplateLiteral(propName)) {
    return propName.text;
  }
  if (ts.isComputedPropertyName(propName)) {
    const inner = unwrapExpression(propName.expression);
    if (ts.isStringLiteral(inner) || ts.isNoSubstitutionTemplateLiteral(inner)) {
      return inner.text;
    }
  }
  return null;
}

function expressionRefersToFactory(expr: ts.Expression, factoryIdents: Set<string>): boolean {
  const unwrapped = unwrapExpression(expr);
  if (ts.isIdentifier(unwrapped)) {
    return factoryIdents.has(unwrapped.text);
  }
  if (ts.isPropertyAccessExpression(unwrapped)) {
    return ELEMENT_FACTORY_NAMES.has(unwrapped.name.text);
  }
  if (ts.isElementAccessExpression(unwrapped) && unwrapped.argumentExpression) {
    const key = unwrapExpression(unwrapped.argumentExpression);
    if (ts.isStringLiteral(key) || ts.isNoSubstitutionTemplateLiteral(key)) {
      return ELEMENT_FACTORY_NAMES.has(key.text);
    }
  }
  return false;
}

function hasRawSelectElementCreation(source: string, fileName = "probe.tsx"): boolean {
  const scriptKind = fileName.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, scriptKind);
  const factoryIdents = new Set<string>(ELEMENT_FACTORY_NAMES);
  const constStrings = new Map<string, string>();

  // Pass 1: collect factory aliases (named imports, destructured properties, variable assignments) and string constants
  const collectBindings = (node: ts.Node) => {
    if (ts.isImportSpecifier(node)) {
      const imported = node.propertyName ? node.propertyName.text : node.name.text;
      if (ELEMENT_FACTORY_NAMES.has(imported)) {
        factoryIdents.add(node.name.text);
      }
    } else if (ts.isVariableDeclaration(node) && node.initializer) {
      if (ts.isIdentifier(node.name)) {
        const init = unwrapExpression(node.initializer);
        if (ts.isStringLiteral(init) || ts.isNoSubstitutionTemplateLiteral(init)) {
          constStrings.set(node.name.text, init.text);
        } else if (expressionRefersToFactory(init, factoryIdents)) {
          factoryIdents.add(node.name.text);
        }
      } else if (ts.isObjectBindingPattern(node.name)) {
        for (const elem of node.name.elements) {
          const sourceKey = elem.propertyName
            ? extractPropertyName(elem.propertyName)
            : ts.isIdentifier(elem.name)
              ? elem.name.text
              : null;
          if (sourceKey && ELEMENT_FACTORY_NAMES.has(sourceKey) && ts.isIdentifier(elem.name)) {
            factoryIdents.add(elem.name.text);
          }
        }
      }
    } else if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isIdentifier(node.left) &&
      expressionRefersToFactory(node.right, factoryIdents)
    ) {
      factoryIdents.add(node.left.text);
    }
    ts.forEachChild(node, collectBindings);
  };
  collectBindings(sf);
  collectBindings(sf); // second pass for chained `const a = React.createElement; const b = a;`

  // Pass 2: detect JSX `<select>` and factory calls creating `"select"`
  let found = false;
  const visit = (node: ts.Node) => {
    if (found) return;
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      if (ts.isIdentifier(node.tagName) && node.tagName.text === "select") {
        found = true;
        return;
      }
    } else if (ts.isCallExpression(node)) {
      if (expressionRefersToFactory(node.expression, factoryIdents)) {
        const firstArg = extractStaticString(node.arguments[0], constStrings);
        if (firstArg === "select") {
          found = true;
          return;
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return found;
}

async function loadSelectShadowGate() {
  const gateModulePath = path.join(rootDir, "scripts/check-css-gates.mjs");
  const parseModulePath = path.join(rootDir, "scripts/css-gates/parse.mjs");
  const surfacesModulePath = path.join(rootDir, "scripts/css-gates/surfaces.mjs");
  const [
    { auditComponentCss, auditSelectShadowCss },
    { parseCssRulesRecursive, parseDeclarations, parseThemeTokens, splitTopLevelCommas, stripCommentsAndDataUris },
    { maxRgbDelta, resolveHexToken }
  ] = await Promise.all([
    import(`file://${gateModulePath}`) as Promise<{
      auditComponentCss: (raw: string, rel?: string) => string[];
      auditSelectShadowCss: (
        raw: string,
        rel?: string,
        opts?: { requireBaseRule?: boolean; requiredControls?: string[] }
      ) => string[];
    }>,
    import(`file://${parseModulePath}`) as Promise<{
      parseCssRulesRecursive: (css: string) => { body: string; conditionChain: string[]; mediaChain: string[]; prelude: string }[];
      parseDeclarations: (body: string) => { cleanVal: string; important: boolean; prop: string; val: string }[];
      parseThemeTokens: (css: string, selectorMarker: string) => Map<string, string>;
      splitTopLevelCommas: (input: string) => string[];
      stripCommentsAndDataUris: (css: string) => string;
    }>,
    import(`file://${surfacesModulePath}`) as Promise<{
      maxRgbDelta: (hexA: string, hexB: string) => number;
      resolveHexToken: (map: Map<string, string>, name: string) => string | null;
    }>
  ]);
  return {
    auditComponentCss,
    auditSelectShadowCss,
    maxRgbDelta,
    parseCssRulesRecursive,
    parseDeclarations,
    parseThemeTokens,
    resolveHexToken,
    splitTopLevelCommas,
    stripCommentsAndDataUris
  };
}

const liftWithFieldFocus = "var(--shadow-lift), 0 0 0 1px var(--field-focus-ring)";

describe("Select & Dropdown Selection Canonical Shadow Invariants", () => {
  it("bakes box-shadow: var(--shadow-lift) and :focus-visible ring into Select, WindowBarSliceMenu, and selection ActionMenu across src and dist CSS", async () => {
    const {
      auditSelectShadowCss,
      parseCssRulesRecursive,
      parseDeclarations,
      splitTopLevelCommas,
      stripCommentsAndDataUris
    } = await loadSelectShadowGate();

    const flattenedSrcStyles = readFlattenedCss(path.join(rootDir, "src/styles.css"));
    const distTokensPath = path.join(rootDir, "dist/tokens.css");
    const distTokensPrefix = fs.existsSync(distTokensPath)
      ? fs.readFileSync(distTokensPath, "utf8").trimEnd()
      : "";

    const targets: { css: string; label: string }[] = [{ css: flattenedSrcStyles, label: "src/styles.css" }];

    for (const distRel of ["dist/styles.css", "dist/bundle.css"]) {
      const distPath = path.join(rootDir, distRel);
      if (fs.existsSync(distPath)) {
        const raw = fs.readFileSync(distPath, "utf8");
        const componentCss =
          distRel === "dist/bundle.css" && distTokensPrefix && raw.startsWith(distTokensPrefix)
            ? raw.slice(distTokensPrefix.length)
            : raw;
        targets.push({ css: componentCss, label: distRel });
      }
    }

    const controls = [
      ".helpra-select__control",
      ".helpra-slice-menu__trigger",
      ".helpra-action-menu__trigger--select"
    ];

    for (const { css, label } of targets) {
      expect(
        auditSelectShadowCss(css, label, { requireBaseRule: true }),
        `${label} must satisfy select-canonical-shadow across all selection controls`
      ).toEqual([]);

      const rules = parseCssRulesRecursive(stripCommentsAndDataUris(css));
      for (const control of controls) {
        const baseShadowValues: string[] = [];
        const focusShadowValues: string[] = [];

        for (const rule of rules) {
          if (rule.mediaChain.length > 0 || rule.conditionChain.length > 0) continue;
          const selectors = splitTopLevelCommas(rule.prelude).map((s) => s.trim());
          const decls = parseDeclarations(rule.body);
          const boxShadows = decls.filter((d) => d.prop === "box-shadow").map((d) => d.cleanVal);
          if (selectors.includes(control)) {
            baseShadowValues.push(...boxShadows);
          }
          if (selectors.includes(`${control}:focus-visible`)) {
            focusShadowValues.push(...boxShadows);
          }
        }

        expect(baseShadowValues, `${label} ${control} must declare box-shadow: var(--shadow-lift)`).toContain(
          "var(--shadow-lift)"
        );
        expect(baseShadowValues, `${label} ${control} must never declare box-shadow: none`).not.toContain("none");
        expect(
          focusShadowValues,
          `${label} ${control}:focus-visible must keep lift with a 1px field focus ring`
        ).toContain(liftWithFieldFocus);
      }
    }
  });

  it("keeps Select fill distinct (RGB delta >= 10 at rest AND on hover) across all Light and Dark surface tiers including Composer FileAttachmentCard", async () => {
    const { maxRgbDelta, parseThemeTokens, resolveHexToken, stripCommentsAndDataUris } = await loadSelectShadowGate();
    const tokensCleaned = stripCommentsAndDataUris(readFlattenedCss(path.join(rootDir, "src/tokens/tokens.css")));
    const lightTokens = parseThemeTokens(tokensCleaned, '[data-theme="light"]');
    const darkTokens = parseThemeTokens(tokensCleaned, '[data-theme="dark"]');

    const mixHex = (hexA: string, weightA: number, hexB: string): string => {
      const parse = (h: string): [number, number, number] => [
        Number.parseInt(h.slice(1, 3), 16),
        Number.parseInt(h.slice(3, 5), 16),
        Number.parseInt(h.slice(5, 7), 16)
      ];
      const [r1, g1, b1] = parse(hexA);
      const [r2, g2, b2] = parse(hexB);
      const ch = (a: number, b: number) => Math.round(a * weightA + b * (1 - weightA)).toString(16).padStart(2, "0");
      return `#${ch(r1, r2)}${ch(g1, g2)}${ch(b1, b2)}`;
    };

    const surfacePairs: readonly { fill: string; surface: string }[] = [
      { fill: "--card-in", surface: "--bg" },
      { fill: "--card-in", surface: "--panel" },
      { fill: "--card-in", surface: "--window" },
      { fill: "--card-in", surface: "--card-bg" },
      { fill: "--composer-attachment-bg", surface: "--panel-strong" },
      { fill: "--panel-strong", surface: "--composer-attachment-bg" },
      { fill: "--card-bg", surface: "--card-in" }
    ];

    for (const [themeName, map] of [
      ["light", lightTokens],
      ["dark", darkTokens]
    ] as const) {
      const shadowLift = (map.get("--shadow-lift") ?? "").trim();
      expect(shadowLift.length, `${themeName} --shadow-lift must be non-empty`).toBeGreaterThan(0);
      expect(shadowLift.toLowerCase()).not.toBe("none");
      expect(resolveHexToken(map, "--focus-ring"), `${themeName} --focus-ring`).not.toBeNull();

      const copperHex = resolveHexToken(map, "--logo-copper");
      expect(copperHex, `${themeName} --logo-copper`).not.toBeNull();

      for (const { fill, surface } of surfacePairs) {
        const fillHex = resolveHexToken(map, fill);
        const surfaceHex = resolveHexToken(map, surface);
        expect(fillHex, `${themeName} ${fill}`).not.toBeNull();
        expect(surfaceHex, `${themeName} ${surface}`).not.toBeNull();

        const restDelta = maxRgbDelta(fillHex!, surfaceHex!);
        expect(
          restDelta,
          `${themeName} rest Select(${fill}=${fillHex}) vs ${surface}(${surfaceHex}) RGB delta=${restDelta} must be >= 10`
        ).toBeGreaterThanOrEqual(10);

        const hoverHex = mixHex(copperHex!, 0.15, fillHex!);
        const hoverDelta = maxRgbDelta(hoverHex, surfaceHex!);
        expect(
          hoverDelta,
          `${themeName} hover Select(15% copper on ${fill}=${hoverHex}) vs ${surface}(${surfaceHex}) RGB delta=${hoverDelta} must be >= 10`
        ).toBeGreaterThanOrEqual(10);
      }
    }
  });

  it("sanitizes Select style in CSR and SSR (blocking backgroundColor, boxShadow, custom props, and CSS injection) while keeping layout styles", () => {
    const styles = readFlattenedCss(path.join(rootDir, "src/styles.css"));

    const hostileStyle = {
      all: "unset",
      background: "transparent",
      backgroundColor: "var(--card-bg)",
      backgroundImage: "none",
      border: "1px solid red",
      boxShadow: "none",
      "box-shadow": "none",
      color: "inherit;box-shadow:none",
      filter: "none",
      maxWidth: 240,
      outline: "none",
      WebkitBoxShadow: "none",
      "--shadow-lift": "none",
      "--focus-ring": "transparent",
      "--helpra-select-bg": "transparent",
      width: "240px"
    } as unknown as Parameters<typeof Select>[0]["style"];

    // SSR check: renderToStaticMarkup must NEVER leak box-shadow / background / CSS-injected declarations
    const ssrHtml = renderToStaticMarkup(
      <Select defaultValue="a" label="SSR Select" style={hostileStyle}>
        <option value="a">Alpha</option>
      </Select>
    );
    expect(ssrHtml).not.toContain("box-shadow");
    expect(ssrHtml).not.toContain("background");
    expect(ssrHtml).not.toContain("--shadow-lift");
    expect(ssrHtml).not.toContain("--focus-ring");
    expect(ssrHtml).not.toContain("outline");
    expect(ssrHtml).not.toContain("border:");
    expect(ssrHtml).toContain("max-width:240px");
    expect(ssrHtml).toContain("width:240px");

    // SSR getter TOCTOU check: enumerable getter returning safe value on read #1 and injected CSS on read #2
    let getterReads = 0;
    const evilGetterStyle: Record<string, unknown> = {};
    Object.defineProperty(evilGetterStyle, "color", {
      enumerable: true,
      get() {
        getterReads += 1;
        return getterReads === 1 ? "inherit" : "inherit;box-shadow:none";
      }
    });
    const getterSsrHtml = renderToStaticMarkup(
      <Select defaultValue="a" label="Getter SSR Select" style={evilGetterStyle as Parameters<typeof Select>[0]["style"]}>
        <option value="a">Alpha</option>
      </Select>
    );
    expect(getterReads).toBe(1);
    expect(getterSsrHtml).toContain('style="color:inherit"');
    expect(getterSsrHtml).not.toContain("box-shadow");

    render(
      <div data-theme="dark">
        <style>{styles}</style>
        <Select defaultValue="a" label="Hardened Select" style={hostileStyle}>
          <option value="a">Alpha</option>
        </Select>
        <Select defaultValue="a" disabled label="Disabled Select">
          <option value="a">Alpha</option>
        </Select>
        <Card>
          <Card>
            <Select defaultValue="a" label="Nested Card Select">
              <option value="a">Alpha</option>
            </Select>
          </Card>
          <Modal heading="Modal Inside Card" onClose={() => {}} open>
            <Select defaultValue="a" label="Modal Inside Card Select">
              <option value="a">Alpha</option>
            </Select>
          </Modal>
        </Card>
        <div className="helpra-task-queue">
          <RowList divider="hairline">
            <RowCard
              title="Task"
              trailing={
                <Select defaultValue="a" label="Task Queue Row Select">
                  <option value="a">Alpha</option>
                </Select>
              }
            />
          </RowList>
        </div>
        <WindowBarSliceMenu
          activeSliceLabel="Open"
          baseLabel="Inbox"
          menuLabel="Filter"
          onSelect={() => {}}
          options={[
            { id: "open", label: "Open" },
            { id: "closed", label: "Closed" }
          ]}
          selectedId="open"
          triggerLabel="Slice selector"
        />
        <ActionMenu
          items={[
            { checked: true, id: "all", label: "All", onSelect: () => {} },
            { checked: false, id: "mine", label: "Mine", onSelect: () => {} }
          ]}
          trigger="All"
          triggerLabel="Selection menu"
        />
        <ActionMenu
          items={[
            { id: "edit", label: "Edit", onSelect: () => {} },
            { id: "delete", label: "Delete", onSelect: () => {} }
          ]}
          triggerLabel="Overflow actions"
        />
      </div>
    );

    const hardenedSelect = screen.getByLabelText("Hardened Select");
    expect(hardenedSelect).toHaveClass("helpra-select__control");
    expect(hardenedSelect.style.boxShadow).toBe("");
    expect(hardenedSelect.style.backgroundColor).toBe("");
    expect(hardenedSelect.style.background).toBe("");
    expect(hardenedSelect.style.color).toBe("");
    expect(hardenedSelect.style.all).toBe("");
    expect(hardenedSelect.style.getPropertyValue("--shadow-lift")).toBe("");
    expect(hardenedSelect.style.getPropertyValue("--helpra-select-bg")).toBe("");
    expect(hardenedSelect.style.maxWidth).toBe("240px");
    expect(hardenedSelect.style.width).toBe("240px");
    expect(getComputedStyle(hardenedSelect).boxShadow).toContain("var(--shadow-lift)");

    const disabledSelect = screen.getByLabelText("Disabled Select");
    expect(disabledSelect).toBeDisabled();
    expect(getComputedStyle(disabledSelect).boxShadow).toBe("none");

    const sliceTrigger = screen.getByRole("button", { name: "Slice selector: Open" });
    expect(sliceTrigger).toHaveClass("helpra-slice-menu__trigger");
    expect(getComputedStyle(sliceTrigger).boxShadow).toContain("var(--shadow-lift)");

    const selectionMenuTrigger = screen.getByRole("button", { name: "Selection menu" });
    expect(selectionMenuTrigger).toHaveClass("helpra-action-menu__trigger", "helpra-action-menu__trigger--select");
    expect(getComputedStyle(selectionMenuTrigger).boxShadow).toContain("var(--shadow-lift)");

    const overflowMenuTrigger = screen.getByRole("button", { name: "Overflow actions" });
    expect(overflowMenuTrigger).toHaveClass("helpra-action-menu__trigger");
    expect(overflowMenuTrigger).not.toHaveClass("helpra-action-menu__trigger--select");
  });

  it("uses TypeScript AST inspection to ensure no raw <select> or createElement('select') exists anywhere in src/**/*.{ts,tsx} outside Select", () => {
    const sourceFiles = walkSourceFiles(path.join(rootDir, "src"));
    const rawSelectFiles: string[] = [];

    for (const file of sourceFiles) {
      const rel = path.relative(rootDir, file);
      const source = fs.readFileSync(file, "utf8");
      if (hasRawSelectElementCreation(source, rel)) {
        rawSelectFiles.push(rel);
      }
    }

    expect(rawSelectFiles).toEqual(["src/primitives/forms/select.tsx"]);

    // AST regression suite: JSX, direct, property, bracket, destructured, chained, aliased import, template literal, const tag
    expect(hasRawSelectElementCreation(`export const X = () => <select />;`)).toBe(true);
    expect(hasRawSelectElementCreation(`export const X = () => createElement("select", null);`)).toBe(true);
    expect(hasRawSelectElementCreation(`export const X = () => React.createElement('select', {});`)).toBe(true);
    expect(hasRawSelectElementCreation("export const X = () => createElement(`select`, {});")).toBe(true);
    expect(hasRawSelectElementCreation(`export const X = () => React["createElement"]("select", {});`)).toBe(true);
    expect(hasRawSelectElementCreation(`const { createElement: h } = React; export const X = () => h("select");`)).toBe(
      true
    );
    expect(
      hasRawSelectElementCreation(`const { ["createElement"]: h } = React; export const X = () => h("select");`)
    ).toBe(true);
    expect(
      hasRawSelectElementCreation(`const fn = React.createElement; const g = fn; export const X = () => g('select');`)
    ).toBe(true);
    expect(
      hasRawSelectElementCreation(`import { createElement as h } from "react"; export const X = () => h("select");`)
    ).toBe(true);
    expect(hasRawSelectElementCreation(`export const X = () => jsx("select", {});`)).toBe(true);
    expect(hasRawSelectElementCreation(`const tag = "select"; export const X = () => createElement(tag, null);`)).toBe(
      true
    );
    expect(hasRawSelectElementCreation(`/* <select /> createElement("select") */ const x = useFieldIds("select", id);`)).toBe(
      false
    );
  });

  it("blocks every CSS Poka-Yoke bypass (strict whitelist, !important, --focus-ring override, color-mix layer, hex escapes, [class...], native nesting)", async () => {
    const { auditComponentCss, auditSelectShadowCss } = await loadSelectShadowGate();

    const fullValidCss = `
      .helpra-select__control {
        background-color: var(--helpra-select-bg, var(--card-in));
        box-shadow: var(--shadow-lift);
      }
      .helpra-select__control:focus-visible {
        box-shadow: ${liftWithFieldFocus};
      }
      .helpra-select__control:disabled {
        background-color: var(--disabled-bg);
        box-shadow: none;
      }
      .helpra-slice-menu__trigger {
        background-color: var(--helpra-select-bg, var(--card-in));
        box-shadow: var(--shadow-lift);
      }
      .helpra-slice-menu__trigger:focus-visible {
        box-shadow: ${liftWithFieldFocus};
      }
      .helpra-action-menu__trigger--select {
        background-color: var(--helpra-select-bg, var(--card-in));
        box-shadow: var(--shadow-lift);
      }
      .helpra-action-menu__trigger--select:focus-visible {
        box-shadow: ${liftWithFieldFocus};
      }
      .helpra-select__control:disabled + .helpra-select__icon {
        color: var(--disabled-ink);
      }
      .helpra-select__control::before {
        box-shadow: none;
      }
      .helpra-action-menu__trigger:not(.helpra-action-menu__trigger--select):focus-visible {
        box-shadow: none;
      }
      button:disabled {
        box-shadow: none;
      }
      @property --helpra-fade-top {
        syntax: "<length>";
        inherits: false;
        initial-value: 0px;
      }
    `;
    expect(auditSelectShadowCss(fullValidCss, "valid.css", { requireBaseRule: true })).toEqual([]);
    expect(auditComponentCss(fullValidCss, "valid.css")).toEqual([]);

    const singleControlOpts = { requireBaseRule: true, requiredControls: ["helpra-select__control"] };

    const validDisabledVariants = `
      .helpra-select__control { box-shadow: var(--shadow-lift); }
      .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
      .helpra-select__control[disabled],
      .helpra-select__control[aria-disabled="true"],
      .helpra-select__control:is(:disabled, [aria-disabled="true"]) { box-shadow: none; }
    `;
    expect(auditSelectShadowCss(validDisabledVariants, "valid-disabled.css", singleControlOpts)).toEqual([]);

    const failingCases: {
      checkComponent?: boolean;
      css: string;
      name: string;
      opts?: { requireBaseRule?: boolean; requiredControls?: string[] };
    }[] = [
      {
        name: "missing base box-shadow",
        opts: singleControlOpts,
        css: `
          .helpra-select__control { background-color: var(--card-in); }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
        `
      },
      {
        name: "base box-shadow set to none",
        opts: singleControlOpts,
        css: `
          .helpra-select__control { box-shadow: none; }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
        `
      },
      {
        name: "base box-shadow !important overrides focus-visible",
        opts: singleControlOpts,
        css: `
          .helpra-select__control { box-shadow: var(--shadow-lift) !important; }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
        `
      },
      {
        name: "ancestor overrides --field-focus-ring to transparent",
        opts: singleControlOpts,
        css: `
          .helpra-select { --field-focus-ring: transparent; }
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
        `
      },
      {
        name: ":root overrides --focus-ring in component CSS",
        opts: singleControlOpts,
        css: `
          :root { --focus-ring: transparent; }
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
        `
      },
      {
        name: "ancestor overrides --shadow-lift to none",
        opts: singleControlOpts,
        css: `
          .helpra-select { --shadow-lift: none; }
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
        `
      },
      {
        name: "invalid color-mix extra shadow layer on base",
        opts: singleControlOpts,
        css: `
          .helpra-select__control { box-shadow: var(--shadow-lift), 0 0 color-mix(in srgb, transparent); }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
        `
      },
      {
        name: "invalid color-mix extra shadow layer on focus-visible",
        opts: singleControlOpts,
        css: `
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}, 0 0 color-mix(in srgb, transparent); }
        `
      },
      {
        name: "hex-escaped selector with whitespace terminator (.\\68 elpra-select__control)",
        opts: singleControlOpts,
        css: `
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
          .\\68 elpra-select__control { box-shadow: none; }
        `
      },
      {
        name: "attribute selector [class~='helpra-select__control'] strips shadow",
        opts: singleControlOpts,
        css: `
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
          [class~="helpra-select__control"] { box-shadow: none; }
        `
      },
      {
        name: "attribute selector [class*='helpra-select'] strips shadow",
        opts: singleControlOpts,
        css: `
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
          [class*="helpra-select"] { box-shadow: none; }
        `
      },
      {
        name: "native CSS nesting descendant rule strips shadow",
        opts: singleControlOpts,
        css: `
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
          .parent { .helpra-select__control { box-shadow: none; } }
        `
      },
      {
        name: "native CSS nesting & rule strips shadow",
        opts: singleControlOpts,
        css: `
          .helpra-select__control {
            box-shadow: var(--shadow-lift);
            & { box-shadow: none; }
          }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
        `
      },
      {
        name: "native CSS nesting @media inside style rule strips shadow",
        opts: singleControlOpts,
        css: `
          .helpra-select__control {
            box-shadow: var(--shadow-lift);
            @media (min-width: 1px) { box-shadow: none; }
          }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
        `
      },
      {
        name: "focus-visible loses var(--field-focus-ring) while keeping only var(--shadow-lift)",
        opts: singleControlOpts,
        css: `
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: var(--shadow-lift); }
        `
      },
      {
        name: "focus-visible zero-width var(--field-focus-ring) layer is rejected",
        opts: singleControlOpts,
        css: `
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: var(--shadow-lift), 0 0 0 0px var(--field-focus-ring); }
        `
      },
      {
        name: "focus-visible field ring is wider than 1px",
        opts: singleControlOpts,
        css: `
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: var(--shadow-lift), 0 0 0 2px var(--field-focus-ring); }
        `
      },
      {
        name: "focus-visible uses the regular button focus color",
        opts: singleControlOpts,
        css: `
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: var(--shadow-lift), 0 0 0 1px var(--focus-ring); }
        `
      },
      {
        name: "focus-visible loses var(--shadow-lift)",
        opts: singleControlOpts,
        css: `
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: 0 0 0 1px var(--field-focus-ring); }
        `
      },
      {
        name: "flat modifier escape hatch",
        opts: singleControlOpts,
        css: `
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
          .helpra-select__control--flat { box-shadow: none; }
        `
      },
      {
        name: ":is(:disabled, .is-flat) smuggling non-disabled branch",
        opts: singleControlOpts,
        css: `
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
          .helpra-select__control:is(:disabled, .is-flat) { box-shadow: none; }
        `
      },
      {
        name: "all: unset reset without restoring shadow",
        opts: singleControlOpts,
        css: `
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
          .helpra-select__control.reset { all: unset; }
        `
      },
      {
        name: "custom raw <select> surface styled without var(--shadow-lift)",
        opts: singleControlOpts,
        css: `
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
          select.custom-dropdown { appearance: none; background: var(--card-in); }
        `
      },
      {
        name: "scoped :where(.helpra-card .helpra-select__control) does not satisfy global base rule",
        opts: singleControlOpts,
        css: `
          :where(.helpra-card .helpra-select__control) { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
        `
      },
      {
        name: "WindowBarSliceMenu missing canonical shadow fails full gate",
        css: `
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
          .helpra-slice-menu__trigger { background: transparent; }
          .helpra-action-menu__trigger--select { box-shadow: var(--shadow-lift); }
          .helpra-action-menu__trigger--select:focus-visible { box-shadow: ${liftWithFieldFocus}; }
        `
      },
      {
        name: "selection ActionMenu missing canonical shadow fails full gate",
        css: `
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
          .helpra-slice-menu__trigger { box-shadow: var(--shadow-lift); }
          .helpra-slice-menu__trigger:focus-visible { box-shadow: ${liftWithFieldFocus}; }
          .helpra-action-menu__trigger--select { box-shadow: none; }
        `
      },
      {
        name: "generic button:focus-visible strips shadow with !important",
        checkComponent: true,
        opts: singleControlOpts,
        css: `
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
          button:focus-visible { box-shadow: none !important; }
        `
      },
      {
        name: "generic button strips box-shadow",
        checkComponent: true,
        opts: singleControlOpts,
        css: `
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
          button { box-shadow: none; }
        `
      },
      {
        name: "generic *:focus-visible strips box-shadow",
        checkComponent: true,
        opts: singleControlOpts,
        css: `
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
          *:focus-visible { box-shadow: none; }
        `
      },
      {
        name: "generic [type='button'] strips box-shadow",
        checkComponent: true,
        opts: singleControlOpts,
        css: `
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
          [type="button"] { box-shadow: none; }
        `
      },
      {
        name: "generic [role='combobox'] strips box-shadow",
        checkComponent: true,
        opts: singleControlOpts,
        css: `
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
          [role="combobox"] { box-shadow: none; }
        `
      },
      {
        name: "shared .helpra-action-menu__trigger:focus-visible without :not(--select) strips shadow",
        checkComponent: true,
        opts: singleControlOpts,
        css: `
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
          .helpra-action-menu__trigger:focus-visible { box-shadow: none !important; }
        `
      },
      {
        name: "@property --field-focus-ring outside tokens*.css overrides field focus ring",
        checkComponent: true,
        opts: singleControlOpts,
        css: `
          @property --field-focus-ring { syntax: "<color>"; inherits: false; initial-value: transparent; }
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
        `
      },
      {
        name: "@property --shadow-lift outside tokens*.css overrides lift token",
        checkComponent: true,
        opts: singleControlOpts,
        css: `
          @property --shadow-lift { syntax: "*"; inherits: false; initial-value: none; }
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
        `
      },
      {
        name: "@property --helpra-select-bg outside tokens*.css breaks surface inheritance",
        checkComponent: true,
        opts: singleControlOpts,
        css: `
          @property --helpra-select-bg { syntax: "<color>"; inherits: false; initial-value: transparent; }
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
        `
      },
      {
        name: "nested @layer escaped @property --f\\6f cus-ring outside tokens*.css",
        checkComponent: true,
        opts: singleControlOpts,
        css: `
          @layer overrides {
            @property --f\\6f cus-ring { syntax: "<color>"; inherits: false; initial-value: transparent; }
          }
          .helpra-select__control { box-shadow: var(--shadow-lift); }
          .helpra-select__control:focus-visible { box-shadow: ${liftWithFieldFocus}; }
        `
      }
    ];

    for (const { checkComponent, css, name, opts } of failingCases) {
      const violations = auditSelectShadowCss(css, `${name}.css`, opts ?? { requireBaseRule: true });
      expect(violations, `Case "${name}" must fail select-canonical-shadow gate`).toEqual(
        expect.arrayContaining([expect.stringContaining("[select-canonical-shadow]")])
      );
      if (checkComponent) {
        const componentViolations = auditComponentCss(css, `${name}.css`);
        expect(componentViolations, `Case "${name}" must also fail check:css component audit`).toEqual(
          expect.arrayContaining([expect.stringContaining("[select-canonical-shadow]")])
        );
      }
    }
  });
});
