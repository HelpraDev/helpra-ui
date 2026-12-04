import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { parseCssRulesRecursive, parseDeclarations, stripCommentsAndDataUris } from "../css-gates/parse.mjs";

const bundlePath = "components/bundle.css";
const widgetPath = "tokens-widget-compat.css";

function digest(text) {
  return createHash("sha256").update(text).digest("hex");
}

/** Identify the token-only files and prefix produced by the Helpra DS projection. */
export function readSyncedTokenPrefix(targetDir) {
  const lock = path.join(targetDir, "sync-source.json");
  if (!fs.existsSync(lock)) return null;
  let source;
  try {
    source = JSON.parse(fs.readFileSync(lock, "utf8"));
  } catch {
    return null;
  }
  const tokensMeta = source?.files?.["tokens.css"];
  const bundleMeta = source?.files?.[bundlePath];
  if (source?.sourcePackage !== "@helpra/ui" || source?.schemaVersion !== 1 ||
      tokensMeta?.append !== widgetPath || bundleMeta?.transform !== "rewrite-font-urls:./fonts/->../fonts/") return null;

  const tokensFile = path.join(targetDir, "tokens.css");
  const widgetFile = path.join(targetDir, widgetPath);
  if (!fs.existsSync(tokensFile) || !fs.existsSync(widgetFile)) return null;
  const tokens = fs.readFileSync(tokensFile, "utf8");
  const widget = fs.readFileSync(widgetFile, "utf8");
  if (digest(tokens) !== tokensMeta.sha256 || digest(widget) !== tokensMeta.appendSha256) return null;
  const suffix = `\n\n${widget.trimEnd()}\n`;
  if (!tokens.endsWith(suffix)) return null;
  const widgetCss = stripCommentsAndDataUris(widget);
  const widgetRules = parseCssRulesRecursive(widgetCss);
  const tokenOnly = !widgetCss.includes("@") && widgetRules.length > 0 &&
    widgetRules.every((rule) => parseDeclarations(rule.body).every(({ prop }) => prop.startsWith("--hw-")));
  if (!tokenOnly) return null;

  const prefix = tokens.slice(0, -suffix.length);
  return {
    bundlePath,
    widgetPath,
    prefix: `${prefix.replace(/url\((["']?)\.\/fonts\//g, "url($1../fonts/")}\n\n`
  };
}
