import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";
import { assertCompleteLucideFeatherLicense } from "./verify-third-party-license.mjs";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, "..");
const srcDir = path.join(rootDir, "src");
const distDir = path.join(rootDir, "dist");
const fontsDir = path.join(rootDir, "fonts");

fs.mkdirSync(distDir, { recursive: true });

// 1. Copy fonts into dist/fonts so ./fonts/*.woff2 resolves cleanly from dist/*.css
const distFontsDir = path.join(distDir, "fonts");
fs.mkdirSync(distFontsDir, { recursive: true });
for (const entry of fs.readdirSync(fontsDir).sort()) {
  fs.copyFileSync(path.join(fontsDir, entry), path.join(distFontsDir, entry));
}

// 2. Flatten src CSS (@import resolution) into self-contained dist assets
function flattenCssImports(filePath, seen = new Set()) {
  const absPath = path.resolve(filePath);
  if (seen.has(absPath)) return "";
  seen.add(absPath);

  const dir = path.dirname(absPath);
  const raw = fs.readFileSync(absPath, "utf8");
  return raw.replace(/@import\s+["']([^"']+)["']\s*;/g, (_match, specifier) => {
    const target = path.resolve(dir, specifier);
    const rel = path.relative(srcDir, target);
    return `/* --- ${rel} --- */\n${flattenCssImports(target, seen)}`;
  });
}

// Emit flat self-contained dist/tokens.css and dist/tokens-compat.css (zero unresolved @import)
const tokensCss = flattenCssImports(path.join(srcDir, "tokens", "tokens.css"));
const tokensCompatCss = flattenCssImports(path.join(srcDir, "tokens", "tokens-compat.css"));
fs.writeFileSync(path.join(distDir, "tokens.css"), tokensCss);
fs.writeFileSync(path.join(distDir, "tokens-compat.css"), tokensCompatCss);

// 3. Flatten src/styles.css (@import resolution) into dist/styles.css
const stylesCss = flattenCssImports(path.join(srcDir, "styles.css"));
fs.writeFileSync(path.join(distDir, "styles.css"), stylesCss);

// 4. Emit dist/bundle.css = tokens.css + styles.css (complete stylesheet for mockups)
const bundleCss = `${tokensCss.trimEnd()}\n\n${stylesCss.trimStart()}`;
fs.writeFileSync(path.join(distDir, "bundle.css"), bundleCss);

// 5. Discover PascalCase exported components from the built ESM bundle
const builtIndexPath = path.join(distDir, "index.js");
let componentNames = [];
if (fs.existsSync(builtIndexPath)) {
  const indexMod = await import(`file://${builtIndexPath}`);
  componentNames = Object.keys(indexMod)
    .filter((key) => /^[A-Z][A-Za-z0-9]*$/.test(key) && (typeof indexMod[key] === "function" || typeof indexMod[key] === "object"))
    .sort();
}

// 6. Read Lucide / Feather license text and FAIL HARD if missing or incomplete
const lucideLicensePath = path.join(rootDir, "node_modules", "lucide-react", "LICENSE");
if (!fs.existsSync(lucideLicensePath)) {
  throw new Error(
    `Missing required Lucide/Feather license file at ${lucideLicensePath}. Cannot build dist/bundle.js without third-party license text.`
  );
}
const lucideLicenseRaw = fs.readFileSync(lucideLicensePath, "utf8").trim();
assertCompleteLucideFeatherLicense(lucideLicenseRaw, lucideLicensePath);
const lucideNoticeBlock = [
  "/*!",
  " * @helpra/ui — Browser DS Bundle (MIT License)",
  " * Includes bundled icons from lucide-react (ISC License) and Feather (MIT License):",
  ...lucideLicenseRaw.split("\n").map((line) => (line.length > 0 ? ` * ${line}` : " *")),
  " */"
].join("\n");

// 7. Build dist/bundle.js as IIFE assigning window.Helpra, using window.React / window.ReactDOM
const reactShimPlugin = {
  name: "helpra-umd-react-shim",
  setup(build) {
    build.onResolve({ filter: /^react$/ }, () => ({ path: "react", namespace: "helpra-shim" }));
    build.onResolve({ filter: /^react-dom$/ }, () => ({ path: "react-dom", namespace: "helpra-shim" }));
    build.onResolve({ filter: /^react\/jsx-(?:dev-)?runtime$/ }, () => ({
      path: "react/jsx-runtime",
      namespace: "helpra-shim"
    }));

    build.onLoad({ filter: /^react$/, namespace: "helpra-shim" }, () => ({
      contents: `
        const R = window.React;
        export default R;
        export const Children = R.Children;
        export const Component = R.Component;
        export const Fragment = R.Fragment;
        export const PureComponent = R.PureComponent;
        export const StrictMode = R.StrictMode;
        export const Suspense = R.Suspense;
        export const cloneElement = R.cloneElement;
        export const createContext = R.createContext;
        export const createElement = R.createElement;
        export const createRef = R.createRef;
        export const forwardRef = R.forwardRef;
        export const isValidElement = R.isValidElement;
        export const lazy = R.lazy;
        export const memo = R.memo;
        export const startTransition = R.startTransition;
        export const useCallback = R.useCallback;
        export const useContext = R.useContext;
        export const useDebugValue = R.useDebugValue;
        export const useDeferredValue = R.useDeferredValue;
        export const useEffect = R.useEffect;
        export const useId = R.useId;
        export const useImperativeHandle = R.useImperativeHandle;
        export const useInsertionEffect = R.useInsertionEffect;
        export const useLayoutEffect = R.useLayoutEffect;
        export const useMemo = R.useMemo;
        export const useReducer = R.useReducer;
        export const useRef = R.useRef;
        export const useState = R.useState;
        export const useSyncExternalStore = R.useSyncExternalStore;
        export const useTransition = R.useTransition;
      `,
      loader: "js"
    }));

    build.onLoad({ filter: /^react-dom$/, namespace: "helpra-shim" }, () => ({
      contents: `
        const RD = window.ReactDOM;
        export default RD;
        export const createPortal = RD.createPortal;
        export const flushSync = RD.flushSync;
      `,
      loader: "js"
    }));

    build.onLoad({ filter: /^react\/jsx-runtime$/, namespace: "helpra-shim" }, () => ({
      contents: `
        const R = window.React;
        export const Fragment = R.Fragment;
        function createJsx(type, props, key) {
          if (key === undefined) {
            return R.createElement(type, props);
          }
          const merged = Object.assign({}, props, { key });
          return R.createElement(type, merged);
        }
        export const jsx = createJsx;
        export const jsxs = createJsx;
        export const jsxDEV = createJsx;
      `,
      loader: "js"
    }));
  }
};

const result = await esbuild.build({
  entryPoints: [path.join(srcDir, "compat", "ds-bundle-entry.ts")],
  bundle: true,
  format: "iife",
  globalName: "__HelpraUI",
  platform: "browser",
  target: ["es2020"],
  jsx: "automatic",
  minify: true,
  legalComments: "none",
  write: false,
  plugins: [reactShimPlugin]
});

const outputFile = result.outputFiles[0];
if (!outputFile) {
  throw new Error("esbuild produced no output for dist/bundle.js");
}

const bannerPayload = {
  format: 4,
  namespace: "Helpra",
  components: componentNames.map((name) => ({ name }))
};
// Line 1 is strictly the @ds-bundle format 4 header; Lucide/Feather ISC+MIT notice follows immediately on line 2.
const headerLine = `/* @ds-bundle: ${JSON.stringify(bannerPayload)} */`;
const iifeCode = outputFile.text.trim();
const bundleJs = `${headerLine}\n${lucideNoticeBlock}\n${iifeCode}\nwindow.Helpra=Object.assign(window.Helpra||{},__HelpraUI);\n`;

fs.writeFileSync(path.join(distDir, "bundle.js"), bundleJs);
console.log(
  `Built dist assets: tokens.css, tokens-compat.css, styles.css, bundle.css, bundle.js (${componentNames.length} components on window.Helpra)`
);
