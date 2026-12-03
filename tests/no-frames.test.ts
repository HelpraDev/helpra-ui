import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const gateUrl = `file://${path.join(root, "scripts/css-gates/no-frames.mjs")}`;
const parserUrl = `file://${path.join(root, "scripts/css-gates/parse.mjs")}`;
const surfaceGateUrl = `file://${path.join(root, "scripts/css-gates/surfaces.mjs")}`;

describe("No decorative frames", async () => {
  const { auditNoFramesCss } = await import(gateUrl) as {
    auditNoFramesCss: (css: string, name?: string) => string[];
  };
  const { flattenCssImports, stripCommentsAndDataUris, walkCssFiles } = await import(parserUrl) as {
    flattenCssImports: (file: string, base: string) => string;
    stripCommentsAndDataUris: (css: string) => string;
    walkCssFiles: (directory: string) => string[];
  };
  const { auditTokenFile } = await import(surfaceGateUrl) as {
    auditTokenFile: (file: string, css: string, violations: string[]) => void;
  };

  it.each(["src", "dist"])("audits all %s stylesheets", (directory) => {
    const files = walkCssFiles(path.join(root, directory));
    // npm test also runs on a fresh checkout, before dist has been built.
    if (directory === "src" || fs.existsSync(path.join(root, directory))) {
      expect(files.length).toBeGreaterThan(0);
    }
    const violations = files.flatMap((file) =>
      auditNoFramesCss(fs.readFileSync(file, "utf8"), path.relative(root, file))
    );
    expect(violations).toEqual([]);
  });

  it.each([
    ":root { --shadow-float: inset 0 0 0 1px rgba(0, 0, 0, .2); }",
    ":root { --shadow-float: 0 0 0 1px rgba(0, 0, 0, .2); }",
    ":root { --shadow-float: var(--hairline-subtle); }",
    ":root { --shadow-float: 0 2px 3px rgba(255, 255, 255, .2); }",
    ":root { --shadow-lift-filter: drop-shadow(0 2px 3px rgba(255, 255, 255, .2)); }",
    ":root { --shadow-modal: 0 12px 28px rgba(0, 0, 0, .2); }",
    ":root { --segmented-selected-shadow: var(--hairline); }",
    "@property --shadow-new { syntax: \"*\"; inherits: true; initial-value: 0 0 0 1px white; }",
    "@keyframes appear { to { box-shadow: 0 0 0 1px var(--hairline); } }",
    ".helpra-card { filter: drop-shadow(0 1px 2px white); }",
    ".helpra-card { -webkit-box-shadow: 0 0 0 1px white; }",
    ":root { --frame-filter: drop-shadow(0 0 1px white); } .pill { filter: var(--frame-filter); }",
    ".pill { -webkit-filter: var(--filter, drop-shadow(0 1px 2px white)); }",
    "@property --frame-filter { syntax: \"*\"; inherits: true; initial-value: drop-shadow(0 1px 2px white); }",
    ".helpra-input:focus-visible { outline: 4px solid var(--ink); }",
    ".helpra-input:focus-visible { outline-width: 4px; }",
    "@starting-style { .pill { border: 1px solid var(--hairline); } }",
    ".pill { @starting-style { border: 1px solid var(--hairline); } }",
    ".helpra-floating-pill { box-shadow: var(--shadow-float), inset 0 0 0 1px var(--hairline-subtle); }",
    ".helpra-action-menu__popup { border-inline: 1px solid var(--hairline); }",
    ".helpra-modal { border-top: 1px solid var(--hairline); }",
    ".helpra-chip { border-width: 1px; border-style: solid; border-color: var(--hairline); }",
    ".helpra-button:is(:focus-visible, :hover) { outline: 1px solid var(--focus-ring); }",
    ".helpra-select__control:focus-visible, .helpra-card { outline: 1px solid var(--focus-ring); }",
    ".helpra-input:not(:focus-visible) { box-shadow: inset 0 0 0 1px var(--field-focus-ring); }",
    "@media (forced-colors: active), (prefers-reduced-motion: no-preference) { .pill { border: 1px solid CanvasText; } }",
    "@media (forced-colors: active) or (prefers-color-scheme: dark) { .pill { border: 1px solid CanvasText; } }",
    "@media not (forced-colors: active) { .pill { border: 1px solid CanvasText; } }",
    "@media (prefers-color-scheme: dark) and (not (forced-colors: active)) { .pill { border: 1px solid CanvasText; } }",
    "@media (prefers-color-scheme: dark) { @media ((not (forced-colors: active))) { .pill { border: 1px solid CanvasText; } } }"
  ])("rejects %s", (css) => {
    expect(auditNoFramesCss(css)).toEqual(expect.arrayContaining([expect.stringContaining("[no-frames]")]));
  });

  it("allows compact dark elevation, internal separators, focus and contrast indicators", () => {
    expect(auditNoFramesCss(`
      :root { --shadow-float: 0 1px 2px rgba(0, 0, 0, .2), 0 4px 8px rgba(0, 0, 0, .16); }
      :root { --icon-filter: drop-shadow(0 1px 2px rgba(0, 0, 0, .2)); }
      .pill { border: 0; box-shadow: var(--shadow-float); }
      .pill > svg { filter: var(--icon-filter); }
      .helpra-table__cell { border-bottom: 1px solid var(--hairline-subtle); }
      .helpra-radio-dot { border: 1px solid var(--text-muted); }
      .helpra-checkbox__input:focus-visible + .helpra-checkbox__box { outline: 1px solid var(--focus-ring); }
      .group:has(> .helpra-input:focus-visible) { box-shadow: 0 0 0 1px var(--focus-ring); }
      @media (forced-colors: active) { .pill { border: 1px solid CanvasText; } }
      @media screen and (forced-colors: active), print and (forced-colors: active) {
        .pill { border: 1px solid CanvasText; }
      }
      @media (prefers-color-scheme: dark) {
        @media (forced-colors: active) { .pill { border: 1px solid CanvasText; } }
      }
    `)).toEqual([]);
  });

  it("keeps the default light popup white and rejects a popup matching its backdrop", () => {
    const source = path.join(root, "src");
    const tokens = stripCommentsAndDataUris(flattenCssImports(path.join(source, "tokens/tokens.css"), source));
    const variants = [
      tokens,
      tokens.replace("--action-menu-surface: var(--card-in);", "--action-menu-surface: #e0dbd2;"),
      tokens.replace("--action-menu-on-card-in: var(--card-bg);", "--action-menu-on-card-in: var(--card-in);"),
      tokens.replace("--action-menu-on-card-in: #4e4e4e;", "--action-menu-on-card-in: var(--card-in);")
    ];
    expect(new Set(variants).size).toBe(variants.length);
    const [canonical, grayLightFill, lightWhiteOnWhite, darkOnDark] = variants.map((css) => {
      const violations: string[] = [];
      auditTokenFile("tokens.css", css, violations);
      return violations.join("\n");
    });
    expect(canonical).toBe("");
    expect(grayLightFill).toContain("[token-canon] light --action-menu-surface");
    expect(lightWhiteOnWhite).toContain("[shadow-on-same-bg:overlay] light --action-menu-on-card-in");
    expect(darkOnDark).toContain("[shadow-on-same-bg:overlay] dark --action-menu-surface");
  });
});
