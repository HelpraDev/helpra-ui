#!/usr/bin/env node
/**
 * Strict Open-Source Hygiene Gate for @helpra/ui:
 * - 0 internal URLs
 * - 0 Linear ticket IDs
 * - 0 local developer filesystem paths (Linux/macOS home directories)
 * - 0 RFC1918 / loopback private IP addresses
 * - 0 secrets / credential tokens / private keys
 * - Strict browser-only import allowlist across src/ and dist/ ESM files + 0 fetch() calls in src/
 * - Scans every unpacked file inside a real `pnpm pack` tarball!
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(scriptDir, "..");

const SCAN_ROOTS = ["src", "scripts", "tests", "dist"];
const EXTRA_FILES = [
  "package.json",
  "README.md",
  "LICENSE",
  "THIRD-PARTY-LICENSES.md",
  "tsconfig.json",
  "tsconfig.build.json",
  "vite.config.ts",
  "vitest.config.ts"
];
const TEXT_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".mjs",
  ".cjs",
  ".css",
  ".json",
  ".md",
  ".txt",
  ".d.ts",
  ".svg",
  ".xml",
  ".html",
  ".yml",
  ".yaml",
  ".map"
]);

// Patterns constructed dynamically so this gate script itself never triggers false positives.
const FORBIDDEN_PATTERNS = [
  {
    name: "internal-url",
    re: new RegExp(`(?:git\\.|stage\\.|api\\.|admin\\.)?helpra(?:-shop)?\\.ru`, "i")
  },
  {
    name: "linear-ticket-id",
    re: new RegExp(`\\b${"SUP"}-\\d+\\b`)
  },
  {
    name: "local-filesystem-path",
    re: new RegExp(`(?:/${"home"}/${"tesold"}|/${"Users"}/[A-Za-z0-9._-]+)`)
  },
  {
    name: "private-ip-address",
    re: /\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|127\.0\.0\.1)\b/
  },
  {
    name: "secret-material",
    re: new RegExp(
      `(?:${"ghp"}_[A-Za-z0-9]{20,}|${"glpat"}-[A-Za-z0-9_-]{16,}|\\b${"sk"}-[A-Za-z0-9]{20,}|${"AKIA"}[0-9A-Z]{16}|${"hlp"}_sk_[A-Za-z0-9_-]+|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)`
    )
  }
];

const ALLOWED_EXTERNAL_IMPORTS = new Set([
  "react",
  "react-dom",
  "react-dom/client",
  "react/jsx-runtime",
  "react/jsx-dev-runtime",
  "lucide-react"
]);

const IMPORT_SPECIFIER_RES = [
  /\b(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']/g,
  /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
  /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g
];

const FORBIDDEN_FETCH_RE = /\b(?:globalThis\.|window\.)?fetch\s*\(/;

function walkTextFiles(dir, files = []) {
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkTextFiles(full, files);
    } else if (entry.isFile()) {
      const lowerName = entry.name.toLowerCase();
      const ext = path.extname(lowerName);
      if (TEXT_EXTENSIONS.has(ext) || lowerName.endsWith(".d.ts")) {
        files.push(full);
      }
    }
  }
  return files;
}

function collectRepoFiles() {
  const files = [];
  for (const file of EXTRA_FILES) {
    const abs = path.join(rootDir, file);
    if (fs.existsSync(abs)) files.push(abs);
  }
  for (const root of SCAN_ROOTS) {
    walkTextFiles(path.join(rootDir, root), files);
  }
  return files.sort();
}

function isAllowedBrowserSpecifier(specifier) {
  if (specifier.startsWith("./") || specifier.startsWith("../")) return true;
  return ALLOWED_EXTERNAL_IMPORTS.has(specifier);
}

function scanTextFile(absPath, label, { checkRuntimeImports, checkFetch, checkForbiddenPatterns = true }) {
  const found = [];
  const content = fs.readFileSync(absPath, "utf8");
  const lines = content.split("\n");

  if (checkForbiddenPatterns) {
    lines.forEach((line, idx) => {
      const lineNo = idx + 1;
      for (const rule of FORBIDDEN_PATTERNS) {
        const match = rule.re.exec(line);
        if (match) {
          found.push(`${label}:${lineNo} [${rule.name}] matched "${match[0]}"`);
        }
      }
      if (checkFetch && FORBIDDEN_FETCH_RE.test(line)) {
        found.push(`${label}:${lineNo} [forbidden-fetch] raw fetch() call is not allowed in src/`);
      }
    });
  }

  if (checkRuntimeImports && /\.(?:ts|tsx|js|mjs|cjs|d\.ts)$/.test(absPath)) {
    const stripped = content
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    for (const re of IMPORT_SPECIFIER_RES) {
      re.lastIndex = 0;
      for (const match of stripped.matchAll(re)) {
        const specifier = match[1] ?? "";
        if (!isAllowedBrowserSpecifier(specifier)) {
          found.push(`${label} [disallowed-runtime-import] "${specifier}" is not in browser-only allowlist`);
        }
      }
    }
  }

  return found;
}

const violations = [];
const repoFiles = collectRepoFiles();

for (const absPath of repoFiles) {
  const rel = path.relative(rootDir, absPath);
  const isSrc = rel.startsWith(`src${path.sep}`);
  const isDistEsm = rel.startsWith(`dist${path.sep}`) && rel !== path.join("dist", "bundle.js");
  violations.push(
    ...scanTextFile(absPath, rel, {
      checkRuntimeImports: isSrc || isDistEsm,
      checkFetch: isSrc
    })
  );
}

// Verify package.json exports strictly target dist/* and zero workspace:* dependencies
const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, "package.json"), "utf8"));
const exportsStr = JSON.stringify(pkg.exports ?? {});
if (exportsStr.includes("./src/")) {
  violations.push("package.json [exports-hygiene] exports must target ./dist/*, never ./src/*");
}
const allDepsStr = JSON.stringify({
  dependencies: pkg.dependencies ?? {},
  devDependencies: pkg.devDependencies ?? {},
  peerDependencies: pkg.peerDependencies ?? {}
});
if (allDepsStr.includes("workspace:")) {
  violations.push("package.json [exports-hygiene] workspace:* dependencies are forbidden");
}

// Pack and scan EVERY file inside the actual publishable tarball
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "helpra-ui-oss-pack-"));
let tarballFileCount = 0;
try {
  const packOut = execFileSync("pnpm", ["pack", "--pack-destination", tmpDir], {
    cwd: rootDir,
    encoding: "utf8",
    env: { ...process.env, pnpm_config_manage_package_manager_versions: "false" }
  }).trim();
  const tgzCandidate = packOut
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.endsWith(".tgz"))
    .at(-1);
  if (!tgzCandidate) {
    throw new Error(`Could not locate packed tarball from output: ${packOut}`);
  }
  const tgzPath = path.isAbsolute(tgzCandidate) ? tgzCandidate : path.resolve(tmpDir, tgzCandidate);
  const archiveEntries = execFileSync("tar", ["-tzf", tgzPath], { encoding: "utf8" })
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  for (const entryPath of archiveEntries) {
    for (const rule of FORBIDDEN_PATTERNS) {
      const match = rule.re.exec(entryPath);
      if (match) {
        violations.push(`tarball-entry:${entryPath} [${rule.name}] matched "${match[0]}"`);
      }
    }
  }
  const unpackedDir = path.join(tmpDir, "unpacked");
  fs.mkdirSync(unpackedDir, { recursive: true });
  execFileSync("tar", ["-xzf", tgzPath, "-C", unpackedDir, "--strip-components=1"]);

  const packedTextFiles = walkTextFiles(unpackedDir).sort();
  tarballFileCount = packedTextFiles.length;
  for (const absPath of packedTextFiles) {
    const rel = path.relative(unpackedDir, absPath);
    const isDistEsm = rel.startsWith(`dist${path.sep}`) && rel !== path.join("dist", "bundle.js");
    violations.push(
      ...scanTextFile(absPath, `tarball:${rel}`, {
        checkRuntimeImports: isDistEsm,
        checkFetch: false
      })
    );
  }
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

if (violations.length > 0) {
  console.error(`OSS hygiene gate failed with ${violations.length} violation(s):`);
  for (const violation of violations) {
    console.error(`  - ${violation}`);
  }
  process.exit(1);
}

console.log(
  `OSS hygiene PASS: 0 violations across ${repoFiles.length} repo files + ${tarballFileCount} packed tarball text files`
);
