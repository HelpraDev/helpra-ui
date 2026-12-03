#!/usr/bin/env node
/**
 * CLI entrypoint for `@helpra/ui` strict Poka-Yoke design-system gate (`npm run check:ds-strict`).
 * Supports auditing `@helpra/ui` itself or any external target directory via `--target <dir>`.
 */

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { runDsStrictCheck } from "./ds-strict/index.mjs";

function parseArgs(argv) {
  let targetDir = undefined;
  let json = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--target" && argv[i + 1]) {
      targetDir = path.resolve(argv[i + 1]);
      i += 1;
    } else if (arg.startsWith("--target=")) {
      targetDir = path.resolve(arg.slice("--target=".length));
    } else if (arg === "--json") {
      json = true;
    }
  }
  return { json, targetDir };
}

export function main(argv = process.argv.slice(2)) {
  const { json, targetDir } = parseArgs(argv);
  if (targetDir !== undefined && !fs.existsSync(targetDir)) {
    console.error(`ds-strict target does not exist: ${targetDir}`);
    process.exit(2);
  }

  const result = runDsStrictCheck(targetDir !== undefined ? { isSelfPackage: false, targetDir } : {});

  if (json) {
    console.log(JSON.stringify(result, null, 2));
    if (!result.ok) process.exit(1);
    return;
  }

  if (!result.ok) {
    console.error(`DS strict gate failed with ${result.violations.length} violation(s):`);
    for (const violation of result.violations) {
      console.error(`  - ${violation}`);
    }
    process.exit(1);
  }

  console.log(
    `DS strict gate PASS: 0 violations (checked ${result.counts.css} CSS, ${result.counts.html} HTML, ${result.counts.tsx} TS/JS files)`
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main();
}
