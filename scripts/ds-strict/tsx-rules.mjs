import ts from "typescript";
import { isForbiddenInlineStyleProp } from "./html-rules.mjs";

const FACTORY_NAMES = new Set(["createElement", "jsx", "jsxs", "jsxDEV"]);
const HELPRA_STYLE_GUARDED_COMPONENTS = new Set([
  "ActionChip", "ActionMenu", "AdvancedSection", "AppShell", "Badge", "Button", "Card", "Checkbox", "ChoiceList",
  "FileAttachmentCard", "FilterChip", "FloatingBar", "FloatingPill", "IconButton",
  "MessageContextRef", "Modal", "SegmentedControl", "Select", "Selectable", "StatusBadge",
  "Switch", "Table", "Toast", "Window"
]);
const PASSIVE_BADGE_ROLES = new Set(["note", "none", "presentation", "status"]);
const INTERACTIVE_JSX_EVENT_RE = /^on[A-Z]/;

function camelToKebab(prop) {
  if (prop.startsWith("--")) return prop;
  return prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
}

function unwrap(expr) {
  let cur = expr;
  while (
    ts.isParenthesizedExpression(cur) ||
    ts.isAsExpression(cur) ||
    ts.isTypeAssertionExpression(cur) ||
    ts.isNonNullExpression(cur) ||
    ts.isSatisfiesExpression(cur)
  ) {
    cur = cur.expression;
  }
  return cur;
}

function collectStaticStrings(node, out = []) {
  if (!node) return out;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    out.push(node.text);
  } else if (ts.isTemplateExpression(node)) {
    out.push(node.head.text);
    for (const span of node.templateSpans) {
      collectStaticStrings(span.expression, out);
      out.push(span.literal.text);
    }
  } else if (ts.isJsxExpression(node) && node.expression) {
    collectStaticStrings(node.expression, out);
  } else if (ts.isCallExpression(node)) {
    for (const arg of node.arguments) collectStaticStrings(arg, out);
  } else if (ts.isConditionalExpression(node)) {
    collectStaticStrings(node.whenTrue, out);
    collectStaticStrings(node.whenFalse, out);
  } else if (ts.isBinaryExpression(node)) {
    collectStaticStrings(node.left, out);
    collectStaticStrings(node.right, out);
  } else if (ts.isArrayLiteralExpression(node)) {
    for (const el of node.elements) collectStaticStrings(el, out);
  } else if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node)) {
    collectStaticStrings(node.expression, out);
  }
  return out;
}

function extractClassTokens(attrNode) {
  const tokens = new Set();
  for (const str of collectStaticStrings(attrNode)) {
    for (const tok of str.trim().split(/\s+/)) {
      if (tok) tokens.add(tok);
    }
  }
  return tokens;
}

function getJsxAttributesMap(attributes) {
  const map = new Map();
  for (const prop of attributes.properties) {
    if (ts.isJsxAttribute(prop) && ts.isIdentifier(prop.name)) {
      map.set(prop.name.text, prop.initializer ?? true);
    }
  }
  return map;
}

function staticStringValue(initializer) {
  if (!initializer || initializer === true) return null;
  if (ts.isStringLiteral(initializer)) return initializer.text;
  if (ts.isJsxExpression(initializer) && initializer.expression) {
    const inner = unwrap(initializer.expression);
    if (ts.isStringLiteral(inner) || ts.isNoSubstitutionTemplateLiteral(inner)) return inner.text;
  }
  return null;
}

function isInteractiveJsxBadge(tagName, attrs) {
  const isBadgeComponent = tagName === "Badge" || tagName === "StatusBadge";
  if ((!isBadgeComponent && tagName !== "span") || attrs.has("href") || attrs.has("tabIndex") || attrs.has("tabindex")) return true;
  const roleVal = (staticStringValue(attrs.get("role")) ?? "").trim().toLowerCase();
  if (attrs.has("role") && (!roleVal || !PASSIVE_BADGE_ROLES.has(roleVal))) return true;
  if (attrs.has("contentEditable")) {
    const init = attrs.get("contentEditable");
    const str = staticStringValue(init);
    const isExplicitFalse =
      (str !== null && str.trim().toLowerCase() === "false") ||
      (ts.isJsxExpression(init) && init.expression && unwrap(init.expression).kind === ts.SyntaxKind.FalseKeyword);
    if (!isExplicitFalse) return true;
  }
  return Array.from(attrs.keys()).some((key) => INTERACTIVE_JSX_EVENT_RE.test(key));
}

function propertyNameText(name) {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNoSubstitutionTemplateLiteral(name)) {
    return name.text;
  }
  if (ts.isComputedPropertyName(name)) {
    const inner = unwrap(name.expression);
    if (ts.isStringLiteral(inner) || ts.isNoSubstitutionTemplateLiteral(inner)) return inner.text;
  }
  return null;
}

function collectLocalJsxBindings(fnNode) {
  const bindings = new Map();
  if (!fnNode) return bindings;
  const walk = (cur) => {
    if (cur !== fnNode && (ts.isFunctionDeclaration(cur) || ts.isFunctionExpression(cur) || ts.isArrowFunction(cur))) {
      return;
    }
    if (ts.isVariableDeclaration(cur) && ts.isIdentifier(cur.name) && cur.initializer) {
      bindings.set(cur.name.text, unwrap(cur.initializer));
    }
    ts.forEachChild(cur, walk);
  };
  walk(fnNode);
  return bindings;
}

function findEnclosingFunction(node) {
  let cur = node.parent;
  while (cur) {
    if (ts.isFunctionDeclaration(cur) || ts.isFunctionExpression(cur) || ts.isArrowFunction(cur)) {
      return cur;
    }
    cur = cur.parent;
  }
  return null;
}

/**
 * Checks strictly whether a JSX element's own children subtree (resolving direct local
 * JSX variable references like `{content}` inside the same component, never siblings)
 * contains a descendant carrying `token` in its className.
 */
function childrenContainClassToken(children, token, localBindings, visited = new Set()) {
  const walkNode = (node) => {
    if (!node || visited.has(node)) return false;
    visited.add(node);

    if (ts.isJsxElement(node)) {
      const attrs = getJsxAttributesMap(node.openingElement.attributes);
      if (extractClassTokens(attrs.get("className")).has(token)) return true;
      return node.children.some(walkNode);
    }
    if (ts.isJsxSelfClosingElement(node)) {
      const attrs = getJsxAttributesMap(node.attributes);
      return extractClassTokens(attrs.get("className")).has(token);
    }
    if (ts.isJsxFragment(node)) {
      return node.children.some(walkNode);
    }
    if (ts.isJsxExpression(node) && node.expression) {
      return walkNode(unwrap(node.expression));
    }
    if (ts.isIdentifier(node)) {
      const bound = localBindings.get(node.text);
      return bound ? walkNode(bound) : false;
    }
    if (ts.isConditionalExpression(node)) {
      return walkNode(unwrap(node.whenTrue)) || walkNode(unwrap(node.whenFalse));
    }
    if (ts.isBinaryExpression(node)) {
      return walkNode(unwrap(node.left)) || walkNode(unwrap(node.right));
    }
    return false;
  };

  return Array.from(children).some(walkNode);
}

function auditJsxStyleObject(sf, rel, tagName, classes, styleInit, violations) {
  if (!styleInit || styleInit === true || !ts.isJsxExpression(styleInit) || !styleInit.expression) return;
  const expr = unwrap(styleInit.expression);
  if (!ts.isObjectLiteralExpression(expr)) return;

  const isHelpraTarget =
    HELPRA_STYLE_GUARDED_COMPONENTS.has(tagName) ||
    Array.from(classes).some((c) => c.startsWith("helpra-") || c === "hq-ref");
  if (!isHelpraTarget) return;

  const isFileCard = tagName === "FileAttachmentCard" || classes.has("helpra-file-card");
  const isBadge = tagName === "Badge" || tagName === "StatusBadge" || classes.has("helpra-badge");

  for (const prop of expr.properties) {
    if (!ts.isPropertyAssignment(prop)) continue;
    const rawKey = propertyNameText(prop.name);
    if (!rawKey) continue;
    const cssKey = camelToKebab(rawKey).toLowerCase();
    const valNode = unwrap(prop.initializer);
    const valStr = ts.isStringLiteral(valNode) || ts.isNoSubstitutionTemplateLiteral(valNode) ? valNode.text.trim() : null;
    const line = sf.getLineAndCharacterOfPosition(prop.getStart(sf)).line + 1;

    if (isBadge && cssKey === "box-shadow" && (valStr === null || valStr.toLowerCase() !== "none")) {
      violations.push(`${rel}:${line} [ds-strict:badge-shadow] <${tagName}> inline style must not set boxShadow`);
    } else if (isFileCard && (cssKey === "width" || cssKey === "inline-size") && valStr !== null && /^100%$/i.test(valStr)) {
      violations.push(`${rel}:${line} [ds-strict:file-card-full-width] <${tagName}> inline style must not set ${rawKey}: "100%"`);
    } else if (isForbiddenInlineStyleProp(cssKey)) {
      violations.push(`${rel}:${line} [ds-strict:inline-style-override] forbidden inline style "${rawKey}" on <${tagName}>`);
    }
  }
}

/**
 * Static TypeScript / JSX AST audit enforcing Helpra DS Poka-Yoke invariants.
 */
export function auditDsStrictTsx(source, rel = "inline.tsx") {
  const violations = [];
  const lower = rel.toLowerCase();
  const scriptKind =
    lower.endsWith(".tsx") ? ts.ScriptKind.TSX :
    lower.endsWith(".jsx") ? ts.ScriptKind.JSX :
    lower.endsWith(".ts") ? ts.ScriptKind.TS : ts.ScriptKind.JS;
  const sf = ts.createSourceFile(rel, source, ts.ScriptTarget.Latest, true, scriptKind);

  const factoryIdents = new Set(FACTORY_NAMES);
  const constStrings = new Map();
  const collect = (node) => {
    if (ts.isImportSpecifier(node)) {
      const imported = node.propertyName ? node.propertyName.text : node.name.text;
      if (FACTORY_NAMES.has(imported)) factoryIdents.add(node.name.text);
    } else if (ts.isVariableDeclaration(node) && node.initializer && ts.isIdentifier(node.name)) {
      const init = unwrap(node.initializer);
      if (ts.isStringLiteral(init) || ts.isNoSubstitutionTemplateLiteral(init)) {
        constStrings.set(node.name.text, init.text);
      } else if (
        (ts.isIdentifier(init) && factoryIdents.has(init.text)) ||
        (ts.isPropertyAccessExpression(init) && FACTORY_NAMES.has(init.name.text))
      ) {
        factoryIdents.add(node.name.text);
      }
    }
    ts.forEachChild(node, collect);
  };
  collect(sf);

  const jsxAncestorClasses = [];

  const checkElement = (node, tagName, attrs, jsxElement) => {
    const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
    const classes = extractClassTokens(attrs.get("className"));
    const roleVal = (staticStringValue(attrs.get("role")) ?? "").toLowerCase();

    if (tagName === "select") {
      const insideWrap = jsxAncestorClasses.some((set) => set.has("helpra-select"));
      if (!insideWrap || !classes.has("helpra-select__control")) {
        violations.push(`${rel}:${line} [ds-strict:raw-select] <select> must be inside .helpra-select with .helpra-select__control`);
      }
    }

    if (roleVal === "switch" && !classes.has("helpra-switch")) {
      violations.push(`${rel}:${line} [ds-strict:custom-switch] role="switch" on <${tagName}> must include .helpra-switch`);
    }

    const isBadgeComponent = tagName === "Badge" || tagName === "StatusBadge";
    if ((isBadgeComponent || classes.has("helpra-badge")) && isInteractiveJsxBadge(tagName, attrs)) {
      violations.push(`${rel}:${line} [ds-strict:interactive-badge] <${tagName}> badge must stay strictly passive and non-interactive`);
    }

    if (classes.has("hq-ref") && tagName !== "MessageContextRef") {
      if (!jsxElement) {
        violations.push(`${rel}:${line} [ds-strict:hq-ref-missing-curve] self-closing .hq-ref element is missing required .hq-ref__curve descendant`);
      } else {
        const localBindings = collectLocalJsxBindings(findEnclosingFunction(jsxElement));
        if (!childrenContainClassToken(jsxElement.children, "hq-ref__curve", localBindings)) {
          violations.push(`${rel}:${line} [ds-strict:hq-ref-missing-curve] .hq-ref element is missing required .hq-ref__curve descendant`);
        }
      }
    }

    auditJsxStyleObject(sf, rel, tagName, classes, attrs.get("style"), violations);
    return classes;
  };

  const visit = (node) => {
    if (ts.isJsxElement(node)) {
      const tagName = node.openingElement.tagName.getText(sf);
      const attrs = getJsxAttributesMap(node.openingElement.attributes);
      const classes = checkElement(node.openingElement, tagName, attrs, node);
      jsxAncestorClasses.push(classes);
      for (const child of node.children) visit(child);
      jsxAncestorClasses.pop();
      return;
    }

    if (ts.isJsxSelfClosingElement(node)) {
      const tagName = node.tagName.getText(sf);
      const attrs = getJsxAttributesMap(node.attributes);
      checkElement(node, tagName, attrs, null);
      return;
    }

    if (ts.isCallExpression(node)) {
      const callee = unwrap(node.expression);
      const isFactory =
        (ts.isIdentifier(callee) && factoryIdents.has(callee.text)) ||
        (ts.isPropertyAccessExpression(callee) && FACTORY_NAMES.has(callee.name.text));
      if (isFactory && node.arguments.length > 0) {
        const arg0 = unwrap(node.arguments[0]);
        const tag =
          ts.isStringLiteral(arg0) || ts.isNoSubstitutionTemplateLiteral(arg0)
            ? arg0.text
            : ts.isIdentifier(arg0)
              ? constStrings.get(arg0.text) ?? null
              : null;
        if (tag === "select") {
          const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
          violations.push(`${rel}:${line} [ds-strict:raw-select] factory call creating raw "select" element is forbidden`);
        }
      }
    }

    ts.forEachChild(node, visit);
  };

  visit(sf);
  return violations;
}
