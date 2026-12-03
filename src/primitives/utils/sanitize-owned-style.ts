import type { CSSProperties } from "react";

export type ForbiddenOwnedStyleProp =
  | "all"
  | "backdropFilter"
  | "background"
  | "backgroundAttachment"
  | "backgroundBlendMode"
  | "backgroundClip"
  | "backgroundColor"
  | "backgroundImage"
  | "backgroundOrigin"
  | "backgroundPosition"
  | "backgroundPositionX"
  | "backgroundPositionY"
  | "backgroundRepeat"
  | "backgroundSize"
  | "border"
  | "borderBlock"
  | "borderBlockColor"
  | "borderBlockEnd"
  | "borderBlockEndColor"
  | "borderBlockEndStyle"
  | "borderBlockEndWidth"
  | "borderBlockStart"
  | "borderBlockStartColor"
  | "borderBlockStartStyle"
  | "borderBlockStartWidth"
  | "borderBlockStyle"
  | "borderBlockWidth"
  | "borderBottom"
  | "borderBottomColor"
  | "borderBottomLeftRadius"
  | "borderBottomRightRadius"
  | "borderBottomStyle"
  | "borderBottomWidth"
  | "borderColor"
  | "borderEndEndRadius"
  | "borderEndStartRadius"
  | "borderImage"
  | "borderImageOutset"
  | "borderImageRepeat"
  | "borderImageSlice"
  | "borderImageSource"
  | "borderImageWidth"
  | "borderInline"
  | "borderInlineColor"
  | "borderInlineEnd"
  | "borderInlineEndColor"
  | "borderInlineEndStyle"
  | "borderInlineEndWidth"
  | "borderInlineStart"
  | "borderInlineStartColor"
  | "borderInlineStartStyle"
  | "borderInlineStartWidth"
  | "borderInlineStyle"
  | "borderInlineWidth"
  | "borderLeft"
  | "borderLeftColor"
  | "borderLeftStyle"
  | "borderLeftWidth"
  | "borderRadius"
  | "borderRight"
  | "borderRightColor"
  | "borderRightStyle"
  | "borderRightWidth"
  | "borderStartEndRadius"
  | "borderStartStartRadius"
  | "borderStyle"
  | "borderTop"
  | "borderTopColor"
  | "borderTopLeftRadius"
  | "borderTopRightRadius"
  | "borderTopStyle"
  | "borderTopWidth"
  | "borderWidth"
  | "boxShadow"
  | "filter"
  | "MozBoxShadow"
  | "outline"
  | "outlineColor"
  | "outlineOffset"
  | "outlineStyle"
  | "outlineWidth"
  | "WebkitBackdropFilter"
  | "WebkitBackgroundClip"
  | "WebkitBoxShadow"
  | "WebkitFilter";

export type ForbiddenColorStyleProp = "color" | "WebkitTextFillColor";
export type ForbiddenInteractionStyleProp = "cursor" | "pointerEvents";

export type OwnedSurfaceStyle<TExtraForbidden extends keyof CSSProperties = never> = Omit<
  CSSProperties,
  ForbiddenOwnedStyleProp | TExtraForbidden
> & {
  readonly [K in ForbiddenOwnedStyleProp | TExtraForbidden]?: never;
} & {
  readonly [K in `--${string}`]?: never;
};

export const allowedLayoutStyleProps = [
  "alignContent", "alignItems", "alignSelf", "aspectRatio", "blockSize", "bottom", "boxSizing",
  "columnGap", "contain", "display", "flex", "flexBasis", "flexDirection", "flexGrow",
  "flexShrink", "flexWrap", "gap", "gridArea", "gridAutoColumns", "gridAutoFlow",
  "gridAutoRows", "gridColumn", "gridColumnEnd", "gridColumnStart", "gridRow",
  "gridRowEnd", "gridRowStart", "gridTemplateColumns", "gridTemplateRows", "height",
  "inlineSize", "inset", "insetBlock", "insetBlockEnd", "insetBlockStart", "insetInline",
  "insetInlineEnd", "insetInlineStart", "isolation", "justifyContent", "justifyItems",
  "justifySelf", "left", "margin", "marginBlock", "marginBlockEnd", "marginBlockStart",
  "marginBottom", "marginInline", "marginInlineEnd", "marginInlineStart", "marginLeft",
  "marginRight", "marginTop", "maxBlockSize", "maxHeight", "maxInlineSize", "maxWidth",
  "minBlockSize", "minHeight", "minInlineSize", "minWidth", "order", "overflow",
  "overflowX", "overflowY", "padding", "paddingBlock", "paddingBlockEnd",
  "paddingBlockStart", "paddingBottom", "paddingInline", "paddingInlineEnd",
  "paddingInlineStart", "paddingLeft", "paddingRight", "paddingTop", "placeContent",
  "placeItems", "placeSelf", "position", "right", "rowGap", "scrollMargin",
  "scrollMarginBlock", "scrollMarginBottom", "scrollMarginInline", "scrollMarginTop",
  "top", "width", "zIndex"
] as const;

export type AllowedLayoutStyleProp = (typeof allowedLayoutStyleProps)[number];

export type SanitizedLayoutStyle = Pick<CSSProperties, AllowedLayoutStyleProp> & {
  readonly [K in ForbiddenOwnedStyleProp | ForbiddenColorStyleProp | `--${string}`]?: never;
};

export interface SanitizeOwnedStyleOptions {
  readonly forbidColor?: boolean | undefined;
  readonly forbidInteraction?: boolean | undefined;
}

const ALLOWED_LAYOUT_STYLE_KEYS = new Set<string>(allowedLayoutStyleProps);
const SAFE_STYLE_KEY_RE = /^[A-Za-z][A-Za-z-]*$/;
const UNSAFE_STYLE_VALUE_RE = /[;{}\r\n\\]|\/\*|\*\/|!\s*important/i;
const FORBIDDEN_PROTOTYPE_NORMS = new Set<string>([
  "constructor",
  "prototype",
  "__proto__",
  "hasownproperty",
  "isprototypeof",
  "propertyisenumerable",
  "tolocalestring",
  "tostring",
  "valueof",
  "__definegetter__",
  "__definesetter__",
  "__lookupgetter__",
  "__lookupsetter__"
]);

function isPrototypeKey(rawKey: string, norm: string): boolean {
  return (
    rawKey in Object.prototype ||
    FORBIDDEN_PROTOTYPE_NORMS.has(norm)
  );
}

function isForbiddenStyleKey(rawKey: string, options: SanitizeOwnedStyleOptions): boolean {
  const trimmed = rawKey.trim();
  if (!trimmed || trimmed !== rawKey || trimmed.startsWith("--") || !SAFE_STYLE_KEY_RE.test(trimmed)) {
    return true;
  }
  const norm = trimmed.toLowerCase().replace(/-/g, "");
  if (isPrototypeKey(trimmed, norm)) {
    return true;
  }
  if (
    norm === "all" ||
    norm === "boxshadow" ||
    norm === "webkitboxshadow" ||
    norm === "mozboxshadow" ||
    norm === "filter" ||
    norm === "webkitfilter" ||
    norm === "backdropfilter" ||
    norm === "webkitbackdropfilter"
  ) {
    return true;
  }
  if (
    norm.startsWith("background") ||
    norm.startsWith("webkitbackground") ||
    norm.startsWith("border") ||
    norm.startsWith("outline")
  ) {
    return true;
  }
  if (options.forbidColor && (norm === "color" || norm === "webkittextfillcolor")) {
    return true;
  }
  if (options.forbidInteraction && (norm === "cursor" || norm === "pointerevents")) {
    return true;
  }
  return false;
}

function isSafeStyleValue(value: unknown): value is string | number {
  if (typeof value === "number") {
    return Number.isFinite(value);
  }
  if (typeof value === "string") {
    return !UNSAFE_STYLE_VALUE_RE.test(value);
  }
  return false;
}

function collectSanitizedEntries(
  style: CSSProperties | undefined,
  allowKey: (key: string) => boolean
): CSSProperties | undefined {
  if (style === undefined || style === null || typeof style !== "object" || Array.isArray(style)) {
    return undefined;
  }

  const cleaned: Record<string, string | number> = {};
  let hasEntries = false;

  for (const [key, value] of Object.entries(style)) {
    if (value === undefined) continue;
    if (!allowKey(key) || !isSafeStyleValue(value)) {
      continue;
    }
    Object.defineProperty(cleaned, key, {
      configurable: true,
      enumerable: true,
      value,
      writable: true
    });
    hasEntries = true;
  }

  return hasEntries ? (cleaned as CSSProperties) : undefined;
}

/**
 * Produces a fresh plain snapshot of strictly whitelisted layout CSS properties matching
 * `SanitizedLayoutStyle`, reading each property once (TOCTOU-safe for SSR & CSR) while
 * rejecting `Object.prototype` keys, surface overrides, custom properties, and CSS injection.
 */
export function sanitizeLayoutStyle(style: CSSProperties | undefined): CSSProperties | undefined {
  return collectSanitizedEntries(style, (key) => ALLOWED_LAYOUT_STYLE_KEYS.has(key));
}

/**
 * Produces a fresh plain snapshot of allowed CSS properties, reading each property
 * once (TOCTOU-safe for SSR & CSR) while stripping `Object.prototype` keys, surface,
 * shadow, border, custom-property, and CSS-injection declarations.
 */
export function sanitizeOwnedStyle(
  style: CSSProperties | undefined,
  options: SanitizeOwnedStyleOptions = {}
): CSSProperties | undefined {
  return collectSanitizedEntries(style, (key) => !isForbiddenStyleKey(key, options));
}
