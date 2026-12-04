import fs from "node:fs";
import { createHash } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const testsDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(testsDir, "..");

async function loadDsStrict() {
  const modPath = path.join(rootDir, "scripts/ds-strict/index.mjs");
  return (await import(`file://${modPath}`)) as {
    auditDsStrictCss: (raw: string, rel?: string, opts?: Record<string, unknown>) => string[];
    auditDsStrictHtml: (raw: string, rel?: string) => string[];
    auditDsStrictTsx: (raw: string, rel?: string) => string[];
    checkShellCorners: (
      page: { evaluate: (fn: unknown, arg: unknown) => Promise<unknown> },
      opts?: Record<string, unknown>
    ) => Promise<{ checked: number; ok: boolean; skipped: boolean; violations: string[] }>;
    runDsStrictCheck: (opts?: { isSelfPackage?: boolean; targetDir?: string }) => {
      counts: { css: number; html: number; tsx: number };
      ok: boolean;
      violations: string[];
    };
  };
}

describe("Unified DS Strict Poka-Yoke Gate (check:ds-strict)", () => {
  it("passes with 0 violations on @helpra/ui itself", async () => {
    const { runDsStrictCheck } = await loadDsStrict();
    const res = runDsStrictCheck();
    expect(res.violations).toEqual([]);
    expect(res.ok).toBe(true);
    expect(res.counts.css).toBeGreaterThan(10);
    expect(res.counts.tsx).toBeGreaterThan(20);
  });

  it("checks projected component CSS separately from its recorded token prefix", async () => {
    const { runDsStrictCheck } = await loadDsStrict();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "helpra-projected-css-"));
    try {
      const core = ':root { --ink: #201710; }\n@font-face { src: url("./fonts/local.woff2"); }';
      const widget = ":root { --hw-panel: #f4ecdf; }\n";
      const tokens = `${core}\n\n${widget}`;
      const bundle = `${core.replace("./fonts/", "../fonts/")}\n\n.menu { color: var(--ink); }`;
      const digest = (value: string) => createHash("sha256").update(value).digest("hex");
      const bundlePath = path.join(dir, "components/bundle.css");
      fs.mkdirSync(path.dirname(bundlePath));
      fs.writeFileSync(bundlePath, bundle);
      fs.writeFileSync(path.join(dir, "tokens.css"), tokens);
      fs.writeFileSync(path.join(dir, "tokens-widget-compat.css"), widget);
      fs.writeFileSync(path.join(dir, "sync-source.json"), JSON.stringify({
        sourcePackage: "@helpra/ui",
        schemaVersion: 1,
        files: {
          "tokens.css": { sha256: digest(tokens), append: "tokens-widget-compat.css", appendSha256: digest(widget) },
          "components/bundle.css": { transform: "rewrite-font-urls:./fonts/->../fonts/" }
        }
      }));
      expect(runDsStrictCheck({ targetDir: dir }).violations).toEqual([]);
      fs.appendFileSync(bundlePath, "\n.menu { color: #db4021; }");
      expect(runDsStrictCheck({ targetDir: dir }).violations).toEqual([
        expect.stringContaining("components/bundle.css [ds-strict:no-invented-colors:raw-hex]")
      ]);
      fs.appendFileSync(path.join(dir, "tokens-widget-compat.css"), ".invalid { color: #db4021; }");
      expect(runDsStrictCheck({ targetDir: dir }).violations).toContainEqual(
        expect.stringContaining("tokens-widget-compat.css [ds-strict:no-invented-colors:raw-hex]")
      );
    } finally {
      fs.rmSync(dir, { force: true, recursive: true });
    }
  });

  it("blocks every forbidden CSS, HTML, and TSX violation in external --target directories", async () => {
    const { auditDsStrictCss, auditDsStrictHtml, auditDsStrictTsx, runDsStrictCheck } = await loadDsStrict();

    // CSS ID selector #face, url(#fade), and string literals must PASS while raw hex values and deprecated token declarations FAIL
    expect(auditDsStrictCss("#face { color: var(--ink); }", "id-selector.css")).toEqual([]);
    expect(
      auditDsStrictCss("#face { color: #176edd; }", "id-selector-bad.css").some((v) =>
        v.includes("[ds-strict:no-invented-colors:raw-hex]")
      )
    ).toBe(true);
    expect(auditDsStrictCss('.figure { filter: url(#fade); content: "#face rgb(1, 2, 3)"; color: var(--ink); }', "url-ref.css")).toEqual([]);
    expect(
      auditDsStrictCss(".figure { filter: url(#fade); color: #176edd; }", "url-ref-bad.css").some((v) =>
        v.includes("[ds-strict:no-invented-colors:raw-hex]")
      )
    ).toBe(true);
    const deprecatedPropDecls = auditDsStrictCss(
      ":root { --primary-bg: var(--ink); --shadow-float: var(--shadow-lift); }",
      "deprecated-props.css"
    );
    expect(deprecatedPropDecls.some((v) => v.includes("[ds-strict:forbidden-primary-bg]"))).toBe(true);
    expect(deprecatedPropDecls.some((v) => v.includes("[ds-strict:forbidden-shadow-float]"))).toBe(true);

    // CSS rule checks (including raw hex/rgb/hsl and hidden .hq-ref__curve)
    const badCss = `
      .x { color: #176edd; border-color: rgb(10, 20, 30); outline-color: hsl(120, 50%, 50%); background: rgba(1, 2, 3, 0.5); box-shadow: var(--shadow-float); }
      .y { background: var(--primary-bg); }
      [role="switch"] { background: var(--card-bg); }
      .helpra-badge { box-shadow: var(--shadow-lift); }
      button.helpra-badge { color: var(--ink); }
      .hq-ref { background: var(--card-bg); box-shadow: var(--shadow-lift); border: 1px solid var(--line); }
      .hq-ref__curve { display: none; }
      .helpra-file-card { width: 100%; }
      .helpra-select__control { box-shadow: none; }
      .helpra-button--primary { box-shadow: none; }
      .helpra-button--ghost { box-shadow: var(--shadow-lift); }
    `;
    const cssViolations = auditDsStrictCss(badCss, "bad.css");
    expect(cssViolations.some((v) => v.includes("[ds-strict:no-invented-colors:raw-hex]"))).toBe(true);
    expect(cssViolations.some((v) => v.includes("[ds-strict:no-invented-colors:raw-color-fn]"))).toBe(true);
    expect(cssViolations.some((v) => v.includes("[ds-strict:forbidden-rgba]"))).toBe(true);
    expect(cssViolations.some((v) => v.includes("[ds-strict:forbidden-shadow-float]"))).toBe(true);
    expect(cssViolations.some((v) => v.includes("[ds-strict:forbidden-primary-bg]"))).toBe(true);
    expect(cssViolations.some((v) => v.includes("[ds-strict:custom-switch]"))).toBe(true);
    expect(cssViolations.some((v) => v.includes("[ds-strict:badge-shadow]"))).toBe(true);
    expect(cssViolations.some((v) => v.includes("[ds-strict:interactive-badge]"))).toBe(true);
    expect(cssViolations.some((v) => v.includes("[ds-strict:hq-ref-surface]"))).toBe(true);
    expect(cssViolations.some((v) => v.includes("[ds-strict:hq-ref-shadow]"))).toBe(true);
    expect(cssViolations.some((v) => v.includes("[ds-strict:hq-ref-border]"))).toBe(true);
    expect(cssViolations.some((v) => v.includes("[ds-strict:hq-ref-curve-hidden]"))).toBe(true);
    expect(cssViolations.some((v) => v.includes("[ds-strict:file-card-full-width]"))).toBe(true);
    expect(cssViolations.some((v) => v.includes("[select-canonical-shadow]"))).toBe(true);
    expect(cssViolations.some((v) => v.includes("[ds-strict:button-shadow]"))).toBe(true);

    // HTML rule checks (clean vs dirty)
    const cleanHtml = `
      <span class="helpra-select"><select class="helpra-select__control"><option>A</option></select></span>
      <button class="helpra-switch" role="switch" aria-checked="true"></button>
      <span class="helpra-badge helpra-badge--info">Info</span>
      <div class="hq-ref"><span class="hq-ref__curve"></span><span class="hq-ref__title">Ref</span></div>
      <div class="helpra-file-card"><span>report.csv</span></div>
      <div class="helpra-shell" style="--helpra-sidebar-width: 240px;"></div>
    `;
    expect(auditDsStrictHtml(cleanHtml, "clean.html")).toEqual([]);

    const dirtyHtml = `
      <style>.x { color: #176edd; box-shadow: var(--shadow-float); }</style>
      <select><option>Raw</option></select>
      <button role="switch" class="my-toggle"></button>
      <button class="helpra-badge">Click me</button>
      <div class="helpra-badge">Div badge</div>
      <a href="#x" class="helpra-badge">Link badge</a>
      <span class="helpra-badge" tabindex="-1">Neg tabindex badge</span>
      <span class="helpra-badge" oncontextmenu="return false">Contextmenu badge</span>
      <span class="helpra-badge" role="checkbox" contenteditable="true" tabindex="0">Editable badge</span>
      <span class="helpra-badge" role="button" style="box-shadow: 0 2px 4px black;">Shadow badge</span>
      <button class="helpra-button helpra-button--primary" style="background: red; border-radius: 0;">Bad</button>
      <div class="hq-ref"><span class="hq-ref__title">No curve</span></div>
      <div class="helpra-file-card" style="width: 100%;">Full width</div>
    `;
    const htmlViolations = auditDsStrictHtml(dirtyHtml, "dirty.html");
    expect(htmlViolations.some((v) => v.includes("[ds-strict:no-invented-colors:raw-hex]"))).toBe(true);
    expect(htmlViolations.some((v) => v.includes("[ds-strict:forbidden-shadow-float]"))).toBe(true);
    expect(htmlViolations.some((v) => v.includes("[ds-strict:raw-select]"))).toBe(true);
    expect(htmlViolations.some((v) => v.includes("[ds-strict:custom-switch]"))).toBe(true);
    expect(htmlViolations.filter((v) => v.includes("[ds-strict:interactive-badge]")).length).toBeGreaterThanOrEqual(7);
    expect(htmlViolations.some((v) => v.includes("[ds-strict:badge-shadow]"))).toBe(true);
    expect(htmlViolations.some((v) => v.includes("[ds-strict:inline-style-override]"))).toBe(true);
    expect(htmlViolations.some((v) => v.includes("[ds-strict:hq-ref-missing-curve]"))).toBe(true);
    expect(htmlViolations.some((v) => v.includes("[ds-strict:file-card-full-width]"))).toBe(true);

    // TSX AST checks (including non-span badge, tabIndex={-1}, onContextMenu, and sibling .hq-ref__curve rejection)
    const dirtyTsx = `
      export function Bad() {
        return (
          <div>
            <select><option>Raw</option></select>
            <button role="switch">Toggle</button>
            <Badge onClickCapture={() => {}} contentEditable role="checkbox" tabIndex={0}>Interactive</Badge>
            <Badge tabIndex={-1}>NegTab</Badge>
            <Badge onContextMenu={() => {}}>CtxMenu</Badge>
            <div className="helpra-badge">DivBadge</div>
            <Button style={{ backgroundColor: "red", boxShadow: "none" }}>Override</Button>
            <div className="hq-ref" />
            <div className="hq-ref"><span>Missing descendant</span></div>
            <span className="hq-ref__curve" />
            <FileAttachmentCard name="a.csv" style={{ width: "100%" }} />
          </div>
        );
      }
    `;
    const tsxViolations = auditDsStrictTsx(dirtyTsx, "bad.tsx");
    expect(tsxViolations.some((v) => v.includes("[ds-strict:raw-select]"))).toBe(true);
    expect(tsxViolations.some((v) => v.includes("[ds-strict:custom-switch]"))).toBe(true);
    expect(tsxViolations.filter((v) => v.includes("[ds-strict:interactive-badge]"))).toHaveLength(4);
    expect(tsxViolations.some((v) => v.includes("[ds-strict:inline-style-override]"))).toBe(true);
    expect(tsxViolations.filter((v) => v.includes("[ds-strict:hq-ref-missing-curve]"))).toHaveLength(2);
    expect(tsxViolations.some((v) => v.includes("[ds-strict:file-card-full-width]"))).toBe(true);

    // External directory walk (--target mode catches raw hex colors as well)
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "helpra-ds-strict-"));
    try {
      fs.writeFileSync(path.join(tmpDir, "page.html"), cleanHtml);
      expect(runDsStrictCheck({ isSelfPackage: false, targetDir: tmpDir }).ok).toBe(true);

      fs.writeFileSync(path.join(tmpDir, "bad.css"), ".helpra-button { color: #176edd; }\n.helpra-file-card { width: 100%; }\n");
      const dirtyRes = runDsStrictCheck({ isSelfPackage: false, targetDir: tmpDir });
      expect(dirtyRes.ok).toBe(false);
      expect(dirtyRes.violations.some((v) => v.includes("[ds-strict:no-invented-colors:raw-hex]"))).toBe(true);
      expect(dirtyRes.violations.some((v) => v.includes("[ds-strict:file-card-full-width]"))).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("verifies checkShellCorners helper contract on desktop pass, missing root failure, shadow mismatch, and throwOnError", async () => {
    const { checkShellCorners } = await loadDsStrict();

    const passRes = await checkShellCorners({
      evaluate: async () => ({ checked: 1, skipped: false, snapshots: [], viewportWidth: 1280, violations: [] })
    });
    expect(passRes.ok).toBe(true);
    expect(passRes.checked).toBe(1);

    const missingRootRes = await checkShellCorners({
      evaluate: async (_fn, arg) => {
        const opts = arg as { allowMissingRoot?: boolean; rootSelector: string };
        return {
          checked: 0,
          skipped: false,
          snapshots: [],
          viewportWidth: 1280,
          violations: opts.allowMissingRoot ? [] : [`${opts.rootSelector}: no visible shell root found on desktop viewport (1280px)`]
        };
      }
    });
    expect(missingRootRes.ok).toBe(false);
    expect(missingRootRes.checked).toBe(0);
    expect(missingRootRes.violations[0]).toContain("no visible shell root");

    const failRes = await checkShellCorners({
      evaluate: async () => ({
        checked: 1,
        skipped: false,
        snapshots: [],
        viewportWidth: 1280,
        violations: ["stage boxShadow === --shadow-panel-edge mismatch"]
      })
    });
    expect(failRes.ok).toBe(false);
    expect(failRes.violations).toHaveLength(1);

    await expect(
      checkShellCorners(
        {
          evaluate: async () => ({
            checked: 1,
            skipped: false,
            snapshots: [],
            viewportWidth: 1280,
            violations: ["bad corner"]
          })
        },
        { throwOnError: true }
      )
    ).rejects.toThrow("checkShellCorners failed");
  });
});
