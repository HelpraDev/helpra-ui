import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { flattenCssImports } from "../css-gates/parse.mjs";
import { auditDsStrictCss } from "./css-rules.mjs";
import { auditDsStrictHtml } from "./html-rules.mjs";
import { auditDsStrictTsx } from "./tsx-rules.mjs";
import { readSyncedTokenPrefix } from "./synced-tokens.mjs";

export { auditDsStrictCss } from "./css-rules.mjs";
export { auditDsStrictHtml } from "./html-rules.mjs";
export { auditDsStrictTsx } from "./tsx-rules.mjs";
export { checkShellCorners } from "./shell-corners.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const pkgRootDir = path.resolve(scriptDir, "..", "..");

const IGNORED_DIRS = new Set(["node_modules", ".git", "coverage", ".next", ".vite", ".turbo", "tmp"]);
const CSS_EXTS = new Set([".css"]);
const HTML_EXTS = new Set([".html", ".htm"]);
const CODE_EXTS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs"]);

function isTokenCssFile(absPath) {
  const base = path.basename(absPath).toLowerCase();
  return base === "tokens.css" || base === "tokens-light.css" || base === "tokens-dark.css" || base === "tokens-compat.css";
}

function isTestFile(absPath) {
  const norm = absPath.replace(/\\/g, "/");
  return (
    norm.includes("/__tests__/") ||
    /(?:^|\/)tests\//.test(norm) ||
    /\.(?:test|spec)\.[a-z]+$/i.test(norm)
  );
}

function walkFiles(dir, out = [], { skipDist = false } = {}) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) continue;
      if (skipDist && entry.name === "dist") continue;
      walkFiles(path.join(dir, entry.name), out, { skipDist });
    } else if (entry.isFile()) {
      out.push(path.join(dir, entry.name));
    }
  }
  return out;
}

/**
 * Runs the unified strict Helpra DS audit on either @helpra/ui itself (default)
 * or any external directory (`targetDir`).
 */
export function runDsStrictCheck(options = {}) {
  const targetDir = path.resolve(options.targetDir ?? pkgRootDir);
  const isSelfPackage = options.isSelfPackage ?? (targetDir === pkgRootDir);
  const violations = [];
  let cssCount = 0;
  let htmlCount = 0;
  let tsxCount = 0;

  if (isSelfPackage) {
    const srcDir = path.join(targetDir, "src");
    const distDir = path.join(targetDir, "dist");
    const srcTokensRaw = flattenCssImports(path.join(srcDir, "tokens", "tokens.css"), srcDir).trimEnd();

    const srcFiles = walkFiles(srcDir).sort();
    const combinedSrcCssParts = [];

    for (const file of srcFiles) {
      const rel = path.relative(targetDir, file);
      const ext = path.extname(file).toLowerCase();
      if (CSS_EXTS.has(ext)) {
        if (isTokenCssFile(file)) continue;
        const raw = fs.readFileSync(file, "utf8");
        cssCount += 1;
        combinedSrcCssParts.push(raw);
        violations.push(...auditDsStrictCss(raw, rel, { checkForbiddenTokens: true, requireSelectBaseRule: false }));
      } else if (HTML_EXTS.has(ext)) {
        htmlCount += 1;
        violations.push(...auditDsStrictHtml(fs.readFileSync(file, "utf8"), rel));
      } else if (CODE_EXTS.has(ext)) {
        tsxCount += 1;
        violations.push(...auditDsStrictTsx(fs.readFileSync(file, "utf8"), rel));
      }
    }

    // Combined src CSS verifies unconditional base Select shadow rules across the whole package.
    violations.push(
      ...auditDsStrictCss(combinedSrcCssParts.join("\n"), "src/**/*.css", {
        checkForbiddenTokens: false,
        requireSelectBaseRule: true
      })
    );

    // Also audit built dist/styles.css and dist/bundle.css when present.
    for (const distName of ["styles.css", "bundle.css"]) {
      const distPath = path.join(distDir, distName);
      if (!fs.existsSync(distPath)) continue;
      const raw = fs.readFileSync(distPath, "utf8");
      const componentCss =
        distName === "bundle.css" && raw.startsWith(srcTokensRaw) ? raw.slice(srcTokensRaw.length) : raw;
      cssCount += 1;
      violations.push(
        ...auditDsStrictCss(componentCss, `dist/${distName}`, {
          checkForbiddenTokens: true,
          requireSelectBaseRule: true
        })
      );
    }
  } else {
    const files = fs.statSync(targetDir).isFile()
      ? [targetDir]
      : walkFiles(targetDir, [], { skipDist: true }).sort();
    const projection = readSyncedTokenPrefix(targetDir);

    for (const file of files) {
      if (isTestFile(file)) continue;
      const rel = path.relative(targetDir, file) || path.basename(file);
      const ext = path.extname(file).toLowerCase();
      if (CSS_EXTS.has(ext)) {
        if (isTokenCssFile(file) || rel === projection?.widgetPath) continue;
        cssCount += 1;
        const raw = fs.readFileSync(file, "utf8");
        const css = projection && rel === projection.bundlePath && raw.startsWith(projection.prefix)
          ? raw.slice(projection.prefix.length)
          : raw;
        violations.push(...auditDsStrictCss(css, rel, { checkForbiddenTokens: true, requireSelectBaseRule: false }));
      } else if (HTML_EXTS.has(ext)) {
        htmlCount += 1;
        violations.push(...auditDsStrictHtml(fs.readFileSync(file, "utf8"), rel));
      } else if (CODE_EXTS.has(ext)) {
        tsxCount += 1;
        violations.push(...auditDsStrictTsx(fs.readFileSync(file, "utf8"), rel));
      }
    }
  }

  return {
    counts: { css: cssCount, html: htmlCount, tsx: tsxCount },
    ok: violations.length === 0,
    targetDir,
    violations
  };
}
