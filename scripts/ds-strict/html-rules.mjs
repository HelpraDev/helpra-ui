import { auditDsStrictCss } from "./css-rules.mjs";

const VOID_TAGS = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"
]);

const ALLOWED_LAYOUT_CUSTOM_PROPS = new Set([
  "--helpra-sidebar-width",
  "--helpra-right-panel-width",
  "--helpra-info-panel-width"
]);

const FORBIDDEN_INLINE_PROP_RE =
  /^(?:all|color|background(?:-[a-z-]+)?|box-shadow|border(?:-[a-z-]+)?|outline(?:-[a-z-]+)?|filter|backdrop-filter|-webkit-(?:box-shadow|filter|backdrop-filter|background-clip))$/i;

const PASSIVE_BADGE_ROLES = new Set(["note", "none", "presentation", "status"]);
const INTERACTIVE_HTML_EVENT_RE = /^on[a-z]/i;

function lineNumberAt(text, index) {
  let line = 1;
  for (let i = 0; i < index; i += 1) {
    if (text[i] === "\n") line += 1;
  }
  return line;
}

function parseAttributes(rawAttrs) {
  const attrs = new Map();
  const attrRe = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  for (const m of rawAttrs.matchAll(attrRe)) {
    const name = (m[1] ?? "").toLowerCase();
    if (!name) continue;
    const val = m[2] ?? m[3] ?? m[4] ?? "";
    attrs.set(name, val);
  }
  return attrs;
}

function classListOf(attrs) {
  return new Set((attrs.get("class") ?? "").trim().split(/\s+/).filter(Boolean));
}

function parseInlineStyleDecls(styleText) {
  const decls = [];
  for (const part of styleText.split(";")) {
    const colon = part.indexOf(":");
    if (colon === -1) continue;
    const prop = part.slice(0, colon).trim().toLowerCase();
    const val = part.slice(colon + 1).trim();
    if (prop) decls.push({ prop, val });
  }
  return decls;
}

function isInteractiveBadgeElement(tag, attrs) {
  if (tag !== "span") return true;
  if (attrs.has("href") || attrs.has("tabindex")) return true;
  const role = (attrs.get("role") ?? "").trim().toLowerCase();
  if (role && !PASSIVE_BADGE_ROLES.has(role)) return true;
  if (attrs.has("contenteditable") && attrs.get("contenteditable").trim().toLowerCase() !== "false") return true;
  for (const attrName of attrs.keys()) {
    if (INTERACTIVE_HTML_EVENT_RE.test(attrName)) return true;
  }
  return false;
}

export function isForbiddenInlineStyleProp(prop) {
  const norm = prop.trim().toLowerCase();
  if (!norm) return false;
  if (norm.startsWith("--")) {
    return !ALLOWED_LAYOUT_CUSTOM_PROPS.has(norm);
  }
  return FORBIDDEN_INLINE_PROP_RE.test(norm);
}

/**
 * Static HTML / mockup audit enforcing Helpra DS strict Poka-Yoke invariants.
 */
export function auditDsStrictHtml(raw, rel = "inline.html") {
  const violations = [];
  const stack = [];
  let i = 0;

  while (i < raw.length) {
    const lt = raw.indexOf("<", i);
    if (lt === -1) break;

    if (raw.startsWith("<!--", lt)) {
      const end = raw.indexOf("-->", lt + 4);
      i = end === -1 ? raw.length : end + 3;
      continue;
    }

    if (raw.startsWith("<!", lt) || raw.startsWith("<?", lt)) {
      const gt = raw.indexOf(">", lt + 2);
      i = gt === -1 ? raw.length : gt + 1;
      continue;
    }

    const closeMatch = /^<\/\s*([a-zA-Z][a-zA-Z0-9:-]*)\s*>/.exec(raw.slice(lt));
    if (closeMatch) {
      const closeTag = closeMatch[1].toLowerCase();
      for (let s = stack.length - 1; s >= 0; s -= 1) {
        if (stack[s].tag === closeTag) {
          const popped = stack.splice(s);
          for (const frame of popped) {
            if (frame.isHqRef && !frame.hasCurve) {
              violations.push(`${rel}:${frame.line} [ds-strict:hq-ref-missing-curve] .hq-ref element is missing required .hq-ref__curve descendant`);
            }
          }
          break;
        }
      }
      i = lt + closeMatch[0].length;
      continue;
    }

    const openMatch = /^<([a-zA-Z][a-zA-Z0-9:-]*)((?:\s+(?:[^"'<>]|"[^"]*"|'[^']*')*)?)\s*(\/?)>/.exec(raw.slice(lt));
    if (!openMatch) {
      i = lt + 1;
      continue;
    }

    const tag = openMatch[1].toLowerCase();
    const attrs = parseAttributes(openMatch[2] ?? "");
    const selfClosing = openMatch[3] === "/" || VOID_TAGS.has(tag);
    const line = lineNumberAt(raw, lt);
    const classes = classListOf(attrs);
    const hasHelpraClass = Array.from(classes).some((c) => c.startsWith("helpra-") || c === "hq-ref");

    if (classes.has("hq-ref__curve")) {
      for (let s = stack.length - 1; s >= 0; s -= 1) {
        if (stack[s].isHqRef) stack[s].hasCurve = true;
      }
    }

    if (tag === "select") {
      const insideSelectWrap = stack.some((frame) => frame.classes.has("helpra-select"));
      if (!insideSelectWrap || !classes.has("helpra-select__control")) {
        violations.push(`${rel}:${line} [ds-strict:raw-select] <select> must be wrapped in .helpra-select and carry .helpra-select__control`);
      }
    }

    if ((attrs.get("role") ?? "").toLowerCase() === "switch" && !classes.has("helpra-switch")) {
      violations.push(`${rel}:${line} [ds-strict:custom-switch] [role="switch"] element must use canonical .helpra-switch`);
    }

    if (classes.has("helpra-badge") && isInteractiveBadgeElement(tag, attrs)) {
      violations.push(
        `${rel}:${line} [ds-strict:interactive-badge] .helpra-badge must stay a passive non-interactive <span> without interactive role, contenteditable, tabindex>=0, href, or event handlers`
      );
    }

    const styleAttr = attrs.get("style");
    if (styleAttr && hasHelpraClass) {
      for (const { prop, val } of parseInlineStyleDecls(styleAttr)) {
        if (classes.has("helpra-badge") && prop === "box-shadow" && val.toLowerCase() !== "none") {
          violations.push(`${rel}:${line} [ds-strict:badge-shadow] .helpra-badge inline style must not set box-shadow: ${val}`);
        } else if (classes.has("helpra-file-card") && (prop === "width" || prop === "inline-size") && /^100%$/i.test(val)) {
          violations.push(`${rel}:${line} [ds-strict:file-card-full-width] .helpra-file-card inline style must not set ${prop}: 100%`);
        } else if (isForbiddenInlineStyleProp(prop)) {
          violations.push(`${rel}:${line} [ds-strict:inline-style-override] forbidden inline style "${prop}: ${val}" on <${tag}>`);
        }
      }
    }

    if (tag === "style" || tag === "script") {
      const closeRe = new RegExp(`</${tag}\\s*>`, "i");
      const contentStart = lt + openMatch[0].length;
      const tail = raw.slice(contentStart);
      const endMatch = closeRe.exec(tail);
      const inner = endMatch ? tail.slice(0, endMatch.index) : tail;
      if (tag === "style") {
        violations.push(...auditDsStrictCss(inner, `${rel}:<style>@L${line}`, { checkForbiddenTokens: true, requireSelectBaseRule: false }));
      }
      i = endMatch ? contentStart + endMatch.index + endMatch[0].length : raw.length;
      continue;
    }

    if (!selfClosing) {
      stack.push({ classes, hasCurve: false, isHqRef: classes.has("hq-ref"), line, tag });
    } else if (classes.has("hq-ref")) {
      violations.push(`${rel}:${line} [ds-strict:hq-ref-missing-curve] self-closing .hq-ref element is missing .hq-ref__curve`);
    }

    i = lt + openMatch[0].length;
  }

  for (const frame of stack) {
    if (frame.isHqRef && !frame.hasCurve) {
      violations.push(`${rel}:${frame.line} [ds-strict:hq-ref-missing-curve] unclosed .hq-ref element is missing .hq-ref__curve`);
    }
  }

  return violations;
}
