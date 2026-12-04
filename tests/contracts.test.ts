import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { createElement } from "react";
import { AgentMessageHeader, ContextRefStack } from "../src/patterns/index.js";
import { Switch } from "../src/primitives/index.js";

const testsDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(testsDir, "..");

function walkCss(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkCss(full));
    } else if (entry.isFile() && entry.name.endsWith(".css")) {
      results.push(full);
    }
  }
  return results.sort();
}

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

function contrastRatio(hexA: string, hexB: string): number {
  const lum = (hex: string) => {
    const [r, g, b] = [
      Number.parseInt(hex.slice(1, 3), 16),
      Number.parseInt(hex.slice(3, 5), 16),
      Number.parseInt(hex.slice(5, 7), 16)
    ].map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
  };
  const [hi, lo] = [lum(hexA), lum(hexB)].sort((a, b) => b - a);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

describe("Design System Canon Contracts", () => {
  it.each(["light", "dark"])("keeps floating shadows compact in the %s theme", (theme) => {
    const themeCss = fs.readFileSync(path.join(rootDir, `src/tokens/tokens-${theme}.css`), "utf8");

    const shadowDeclarations = themeCss.match(/^  --shadow.*;$/gm) ?? [];

    expect(shadowDeclarations).toEqual(expect.arrayContaining([
      expect.stringMatching(/--shadow-tight: 0 1px 2px rgba\([^)]+\), 0 2px 8px rgba\([^)]+\);/),
      "  --shadow: var(--shadow-tight);",
      expect.stringMatching(/--shadow-panel-edge: 0 1px 2px rgba\([^)]+\), 0 2px 4px rgba\([^)]+\);/),
      expect.stringMatching(/--shadow-float: 0 1px 2px rgba\([^)]+\), 0 2px 6px rgba\([^)]+\);/),
      expect.stringMatching(/--shadow-fab: 0 1px 2px rgba\([^)]+\), 0 4px 10px rgba\([^)]+\);/),
      expect.stringMatching(/--shadow-overlay: 0 1px 2px rgba\([^)]+\), 0 4px 12px rgba\([^)]+\);/),
      expect.stringMatching(/--shadow-modal: 0 2px 6px rgba\([^)]+\), 0 6px 16px rgba\([^)]+\);/)
    ]));
  });

  it("keeps dialog elevation distinct from menus and flat cards", () => {
    const css = readFlattenedCss(path.join(rootDir, "src/styles.css"));
    const { container } = render(createElement("div", null,
      createElement("style", null, css),
      createElement("div", { className: "helpra-action-menu" },
        createElement("div", { className: "helpra-action-menu__popup helpra-window-title-menu__popup" })
      ),
      createElement("div", { className: "helpra-usage" }),
      createElement("div", { className: "helpra-modal" },
        createElement("div", { className: "helpra-card helpra-card--flat" })
      )
    ));

    const menu = container.querySelector(".helpra-action-menu__popup");
    const usage = container.querySelector(".helpra-usage");
    const dialog = container.querySelector(".helpra-modal");
    const flatCard = container.querySelector(".helpra-card--flat");
    expect(menu && getComputedStyle(menu).boxShadow).toBe("var(--shadow-overlay)");
    expect(usage && getComputedStyle(usage).boxShadow).toBe("var(--shadow-overlay)");
    expect(dialog && getComputedStyle(dialog).boxShadow).toBe("var(--shadow-modal)");
    expect(flatCard && getComputedStyle(flatCard).boxShadow).toBe("none");
  });

  it("defines Light and Dark themes with Works badge and primary tokens and only the shared widget green", () => {
    const tokensCss = readFlattenedCss(path.join(rootDir, "src/tokens/tokens.css"));

    expect(tokensCss).toContain('[data-theme="light"]');
    expect(tokensCss).toContain('[data-theme="dark"]');
    expect(new Set(tokensCss.match(/--hw-[a-z0-9-]+(?=:)/gi))).toEqual(new Set(["--hw-green"]));

    // Light + Dark Works primary button tokens (white ink + warm copper fill >= 3.4:1 in Light)
    const lightTokensCss = fs.readFileSync(path.join(rootDir, "src/tokens/tokens-light.css"), "utf8");
    const darkTokensCss = fs.readFileSync(path.join(rootDir, "src/tokens/tokens-dark.css"), "utf8");
    expect(lightTokensCss).toContain("--works-primary-bg: #bf7958;");
    expect(lightTokensCss).toContain("--works-primary-ink: #ffffff;");
    expect(contrastRatio("#ffffff", "#bf7958")).toBeGreaterThanOrEqual(3.4);
    expect(darkTokensCss).toContain("--works-primary-bg: rgba(211, 116, 81, 0.42);");
    expect(darkTokensCss).toContain("--works-primary-ink: #ffffff;");

    // Selectable copper glass tokens
    expect(tokensCss).toContain("--selectable-selected-bg: #f2dfd3;");
    expect(tokensCss).toContain("--selectable-selected-bg: #48372f;");

    // Works-canon calm rgba Badge fills + neutral base ink
    for (const tone of ["neutral", "accent", "info", "success", "warning", "danger"]) {
      expect(tokensCss).toMatch(new RegExp(`--badge-${tone}-bg:\\s*rgba\\(`));
      expect(tokensCss).toContain(`--badge-${tone}-ink: #3b3937;`);
      expect(tokensCss).toContain(`--badge-${tone}-ink: #e7e4de;`);
    }

    // Dark outgoing chat ink matches canon #ffffff & unified Inter font stack retains Inter Cyrillic fallback
    expect(tokensCss).toContain("--chat-user-ink: #ffffff;");
    expect(tokensCss).toContain('Inter, "Inter Cyrillic"');

    // Checkbox still uses --switch-off-border for its unchecked outline.
    expect(tokensCss).toContain("--switch-off-border: #766a5e;");
    for (const lightSurface of ["#dcd7cf", "#edeae5", "#f7f5f1", "#ffffff"]) {
      expect(contrastRatio("#766a5e", lightSurface)).toBeGreaterThanOrEqual(3.0);
    }
    for (const darkSurface of ["#232323", "#2a2a2a", "#3a3a3a", "#454545"]) {
      expect(contrastRatio("#a8a39e", darkSurface)).toBeGreaterThanOrEqual(3.0);
    }
  });

  it.each(["light", "dark"])("keeps both Switch states borderless with a white thumb in %s", (theme) => {
    const tokens = readFlattenedCss(path.join(rootDir, "src/tokens/tokens.css"));
    const styles = readFlattenedCss(path.join(rootDir, "src/styles.css"));
    const { container } = render(createElement("div", { "data-theme": theme },
      createElement("style", null, tokens + styles),
      createElement(Switch, { "aria-label": "Off", checked: false, onCheckedChange: () => {} }),
      createElement(Switch, { "aria-label": "On", checked: true, onCheckedChange: () => {} })
    ));

    for (const checked of [false, true]) {
      const track = screen.getByRole("switch", { checked });
      const style = getComputedStyle(track);
      for (const side of ["top", "right", "bottom", "left"]) {
        expect(style.getPropertyValue(`border-${side}-width`), `${side} border when checked=${checked}`).toBe("0px");
      }
    }

    // JSDOM can't compute pseudo-element styles. Check the shared declaration and any state overrides.
    const sheet = container.querySelector("style")?.sheet;
    if (!sheet) throw new Error("Expected the package stylesheet");
    const thumbBackgrounds = Array.from(sheet.cssRules).flatMap((rule) => {
      if (!(rule instanceof CSSStyleRule)) return [];
      const { selectorText, style } = rule;
      if (!selectorText.includes(".helpra-switch") || !selectorText.includes("::after")) return [];
      return [style.getPropertyValue("background"), style.getPropertyValue("background-color")].filter(Boolean);
    });
    expect(thumbBackgrounds).toEqual(["white"]);
  });

  it.each(["light", "dark"])("keeps the role name above 4.5:1 on %s chat surfaces", (theme) => {
    const css = fs.readFileSync(path.join(rootDir, "src/tokens", "tokens-" + theme + ".css"), "utf8");
    const styles = readFlattenedCss(path.join(rootDir, "src/styles.css"));
    render(createElement("div", { "data-theme": theme },
      createElement("style", null, styles),
      createElement(AgentMessageHeader, { name: "Editor", icon: "E", tone: "violet" })
    ));
    const color = getComputedStyle(screen.getByText("Editor")).color;
    const token = /^var\((--[\w-]+)\)$/.exec(color)?.[1];
    if (!token) throw new Error("Expected a theme token for the role name");
    function hex(name: string) {
      const value = css.match(new RegExp(name + ": (#[a-f0-9]{6});", "i"))?.[1];
      if (!value) throw new Error("Missing theme color " + name);
      return value;
    }
    for (const surface of ["--bg", "--panel", "--panel-strong", "--card-bg", "--card-in"]) {
      expect(contrastRatio(hex(token), hex(surface))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("gives mixed-length references the same width and inset in the bottom-aligned column", () => {
    const styles = readFlattenedCss(path.join(rootDir, "src/styles.css"));
    render(createElement("div", null, createElement("style", null, styles),
      createElement(AgentMessageHeader, { name: "Editor", icon: "E", context: createElement(ContextRefStack, {
        refs: [{ id: "a", actor: "Editor", title: "Short", href: "#short" },
          { id: "b", actor: "Writer", title: "Much longer document title", href: "#long" }]
      }) })
    ));
    const links = screen.getAllByRole("link");
    const stack = links[0]?.parentElement;
    if (!stack) throw new Error("Expected references inside a column");
    expect(getComputedStyle(stack).flexDirection).toBe("column");
    expect(getComputedStyle(stack).alignItems).toBe("flex-end");
    for (const link of links) {
      expect(link.parentElement).toBe(stack);
      expect(getComputedStyle(link).width).toBe("100%");
      expect(getComputedStyle(link).boxSizing).toBe("border-box");
      expect(getComputedStyle(link).marginLeft).toBe("0px");
      const curve = link.querySelector(".hq-ref__curve");
      if (!curve) throw new Error("Expected a Stage 1 reference");
      expect(getComputedStyle(curve).display).toBe("block");
    }
  });

  it("enforces zero raw invented colors, zero --primary-bg on buttons, and zero uppercase across component CSS", () => {
    const tokensDirPrefix = `${path.join(rootDir, "src", "tokens")}${path.sep}`;
    const componentCssFiles = walkCss(path.join(rootDir, "src")).filter((file) => !file.startsWith(tokensDirPrefix));

    const hexRe = /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/;
    const colorFnRe = /\b(?:rgba?|hsla?)\(/i;

    for (const file of componentCssFiles) {
      const css = fs.readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
      expect(css, `${path.relative(rootDir, file)} must have zero raw hex colors`).not.toMatch(hexRe);
      expect(css, `${path.relative(rootDir, file)} must have zero raw rgb/hsl calls`).not.toMatch(colorFnRe);
      expect(css, `${path.relative(rootDir, file)} must not use deprecated --primary-bg`).not.toMatch(/var\(\s*--primary-bg\b/);
      expect(css, `${path.relative(rootDir, file)} must not use uppercase text-transform`).not.toMatch(/text-transform\s*:\s*uppercase/i);
    }
  });

  it("enforces FileAttachmentCard hug-content sizing, Selectable zero-border invariant, MessageContextRef curve, and prefers-reduced-motion", () => {
    const attachmentsCss = fs.readFileSync(path.join(rootDir, "src/workspace/attachments/attachments.css"), "utf8");
    expect(attachmentsCss).toContain("width: fit-content;");
    expect(attachmentsCss).toContain("max-width: min(420px, 100%);");
    expect(attachmentsCss).toContain("padding: 10px 16px 10px 14px;");
    expect(attachmentsCss).toContain("background: var(--composer-attachment-bg);");

    const chatCssFocus = fs.readFileSync(path.join(rootDir, "src/workspace/chat/chat.css"), "utf8");
    expect(chatCssFocus).toContain(":focus-visible");

    const selectableCss = fs.readFileSync(path.join(rootDir, "src/primitives/selectable/selectable.css"), "utf8");
    expect(selectableCss).toContain("background: var(--selectable-selected-bg);");
    expect(selectableCss).toContain("@media (prefers-reduced-motion: reduce)");

    const chatCss = fs.readFileSync(path.join(rootDir, "src/workspace/chat/chat.css"), "utf8");
    expect(chatCss).toContain(".hq-ref__curve");
    expect(chatCss).toContain("@media (prefers-reduced-motion: reduce)");

    const buttonCss = fs.readFileSync(path.join(rootDir, "src/primitives/button/button.css"), "utf8");
    expect(buttonCss).toContain("background: var(--works-primary-bg);");
    expect(buttonCss).toContain("color: var(--works-primary-ink);");
    expect(buttonCss).toContain("box-shadow: var(--shadow-lift);");
  });

  it("keeps field focus subtle in both themes and avoids double focus indicators", () => {
    const lightTokens = fs.readFileSync(path.join(rootDir, "src/tokens/tokens-light.css"), "utf8");
    const darkTokens = fs.readFileSync(path.join(rootDir, "src/tokens/tokens-dark.css"), "utf8");
    expect(lightTokens).toContain("--field-focus-ring: rgba(147, 108, 88, 0.38);");
    expect(darkTokens).toContain("--field-focus-ring: rgba(208, 167, 143, 0.38);");

    const formsCss = fs.readFileSync(path.join(rootDir, "src/primitives/forms/forms.css"), "utf8");
    const inputFocusMatch = /\.helpra-input:focus-visible\s*\{([^}]*)\}/.exec(formsCss);
    expect(inputFocusMatch, ".helpra-input:focus-visible rule must exist").not.toBeNull();
    const inputFocusBody = inputFocusMatch?.[1] ?? "";
    expect(inputFocusBody).toContain("box-shadow: inset 0 0 0 1px var(--field-focus-ring);");
    expect(inputFocusBody).toContain("outline-offset: -1px;");

    const composerCss = fs.readFileSync(path.join(rootDir, "src/workspace/chat/composer.css"), "utf8");
    expect(composerCss).toContain("box-shadow: var(--shadow-lift), 0 0 0 1px var(--field-focus-ring);");
    expect(composerCss).toContain("outline: 1px solid var(--field-focus-ring);");

    const inspectorCss = fs.readFileSync(path.join(rootDir, "src/workspace/inspector/inspector.css"), "utf8");
    expect(inspectorCss).toMatch(/\.helpra-compact-rail-search:focus-within\s*\{\s*outline: 1px solid var\(--field-focus-ring\);/);

    const componentCssFiles = walkCss(path.join(rootDir, "src"))
      .filter((file) => !file.includes(`${path.sep}tokens${path.sep}`));
    const ruleRe = /([^{}@]+)\{([^{}]*)\}/g;
    for (const file of componentCssFiles) {
      const css = fs.readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
      expect(css, path.relative(rootDir, file)).not.toMatch(/\b2px(?: solid)? var\(--(?:field-|selectable-)?focus-ring\)/);
      for (const match of css.matchAll(ruleRe)) {
        const selector = (match[1] ?? "").trim();
        if (!/:focus(?:-visible|-within)?\b/.test(selector)) continue;
        const body = match[2] ?? "";
        const shadowMatch = /\bbox-shadow\s*:\s*([^;]+)/i.exec(body);
        const outlineMatch = /\boutline\s*:\s*([^;]+)/i.exec(body);
        const hasShadow = Boolean(shadowMatch && !/^none\b/i.test((shadowMatch[1] ?? "").trim()));
        const hasVisibleOutline = Boolean(
          outlineMatch && !/\b(?:none|transparent)\b|^0(?:px)?\b/i.test((outlineMatch[1] ?? "").trim())
        );
        expect(
          hasShadow && hasVisibleOutline,
          `${path.relative(rootDir, file)} (${selector}) must not draw both box-shadow and visible outline on :focus-visible`
        ).toBe(false);
      }
    }
  });

  it("publishes strict dist/* exports and valid @ds-bundle format 4 header when dist/bundle.js is built", () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, "package.json"), "utf8")) as {
      exports: Record<string, unknown>;
      files?: string[];
      name: string;
      publishConfig?: { access?: string };
      sideEffects?: string[];
    };
    expect(pkg.name).toBe("@helpra/ui");
    expect(pkg.publishConfig?.access).toBe("public");
    expect(pkg.sideEffects).toContain("./dist/bundle.js");
    expect(pkg.files).toContain("THIRD-PARTY-LICENSES.md");
    expect(fs.existsSync(path.join(rootDir, "THIRD-PARTY-LICENSES.md"))).toBe(true);
    expect(JSON.stringify(pkg.exports)).not.toContain("./src/");

    const requiredIscClause = "Permission to use, copy, modify, and/or distribute";
    const requiredMitClause = "Permission is hereby granted, free of charge";
    const thirdPartyText = fs.readFileSync(path.join(rootDir, "THIRD-PARTY-LICENSES.md"), "utf8");
    expect(thirdPartyText).toContain(requiredIscClause);
    expect(thirdPartyText).toContain(requiredMitClause);

    const bundlePath = path.join(rootDir, "dist/bundle.js");
    if (fs.existsSync(bundlePath)) {
      const bundleContent = fs.readFileSync(bundlePath, "utf8");
      const firstLine = bundleContent.split("\n", 1)[0] ?? "";
      const match = /^\/\* @ds-bundle: (\{.*\}) \*\/$/.exec(firstLine);
      expect(match).not.toBeNull();
      expect(bundleContent).toContain(requiredIscClause);
      expect(bundleContent).toContain(requiredMitClause);
      const parsed = JSON.parse(match?.[1] ?? "{}") as {
        format: number;
        namespace: string;
        components: { name: string }[];
      };
      expect(parsed.format).toBe(4);
      expect(parsed.namespace).toBe("Helpra");
      expect(parsed.components.map((c) => c.name)).toEqual(
        expect.arrayContaining(["Button", "Badge", "Selectable", "AppShell", "Composer", "DiffCard", "FileAttachmentCard", "MessageContextRef"])
      );
    }
  });
});
