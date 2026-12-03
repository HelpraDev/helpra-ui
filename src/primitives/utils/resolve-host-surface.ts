export const hostSurfaces = ["bg", "panel", "panel-strong", "card-bg", "card-in"] as const;
export type HostSurface = (typeof hostSurfaces)[number];

const SURFACE_VAR_RE =
  /\bvar\(\s*--(panel-strong|card-bg|card-in|surface-panel|page-bg|window|panel|bg)\s*(?:,[^)]*)?\)/i;

const LIBRARY_SURFACE_CLASSES = [
  "helpra-card",
  "helpra-panel",
  "helpra-panel-surface",
  "helpra-window",
  "helpra-stage",
  "helpra-setup__window",
  "helpra-setup-card",
  "helpra-modal",
  "helpra-popover",
  "helpra-floating-bar",
  "helpra-floating-pill",
  "helpra-composer-shell",
  "helpra-entity-card",
  "helpra-task-queue",
  "helpra-metric",
  "helpra-notice",
  "helpra-diff-card",
  "helpra-source-banner",
  "helpra-row-card",
  "helpra-table-wrap",
  "helpra-file-card",
  "helpra-shell",
  "helpra-right-panel",
  "helpra-object-info-panel"
] as const;

function mapTokenNameToSurface(tokenName: string): HostSurface | null {
  switch (tokenName.toLowerCase()) {
    case "bg":
    case "page-bg":
      return "bg";
    case "panel":
    case "window":
    case "surface-panel":
      return "panel";
    case "panel-strong":
      return "panel-strong";
    case "card-bg":
      return "card-bg";
    case "card-in":
      return "card-in";
    default:
      return null;
  }
}

function isLibrarySurfaceHost(el: HTMLElement): boolean {
  if (el.hasAttribute("data-surface")) {
    return true;
  }
  for (const cls of LIBRARY_SURFACE_CLASSES) {
    if (cls === "helpra-card") {
      if (el.classList.contains("helpra-card") && !el.classList.contains("helpra-card--flat")) {
        return true;
      }
      continue;
    }
    if (el.classList.contains(cls)) {
      return true;
    }
  }
  return false;
}

function parseColorRgb(raw: string): readonly [number, number, number, number] | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "transparent") {
    return null;
  }
  const hexMatch = /^#([0-9a-f]{6})$/i.exec(trimmed);
  if (hexMatch) {
    const hex = hexMatch[1] ?? "";
    return [
      Number.parseInt(hex.slice(0, 2), 16),
      Number.parseInt(hex.slice(2, 4), 16),
      Number.parseInt(hex.slice(4, 6), 16),
      1
    ];
  }
  const rgbMatch =
    /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/i.exec(trimmed);
  if (rgbMatch) {
    return [
      Math.round(Number(rgbMatch[1])),
      Math.round(Number(rgbMatch[2])),
      Math.round(Number(rgbMatch[3])),
      rgbMatch[4] === undefined ? 1 : Number(rgbMatch[4])
    ];
  }
  const srgbMatch =
    /^color\(\s*srgb\s+([\d.eE+-]+)\s+([\d.eE+-]+)\s+([\d.eE+-]+)(?:\s*\/\s*([\d.eE+-]+))?\s*\)$/i.exec(trimmed);
  if (srgbMatch) {
    return [
      Math.round(Number(srgbMatch[1]) * 255),
      Math.round(Number(srgbMatch[2]) * 255),
      Math.round(Number(srgbMatch[3]) * 255),
      srgbMatch[4] === undefined ? 1 : Number(srgbMatch[4])
    ];
  }
  return null;
}

export function hasCardInBackdrop(start: Element | null): boolean {
  const view = start?.ownerDocument.defaultView;
  if (!view) return false;

  for (let ancestor: Element | null = start; ancestor !== null; ancestor = ancestor.parentElement) {
    const style = view.getComputedStyle(ancestor);
    const color = style.backgroundColor;
    if (!color || color === "transparent") continue;

    // Other computed color spaces, such as oklch(), serialize alpha after a slash.
    const fill = parseColorRgb(color);
    const alpha = fill?.[3] ?? Number(/\/\s*([\d.eE+-]+)\s*\)$/.exec(color)?.[1] ?? 1);
    if (alpha < 1) continue;

    const token = style.getPropertyValue("--card-in").trim();
    const cardIn = parseColorRgb(token);
    return color === token || (fill !== null && cardIn !== null &&
      fill.every((channel, index) => channel === cardIn[index]));
  }

  return false;
}

function splitStyleDeclarations(styleAttr: string): readonly string[] {
  const cleaned = styleAttr.replace(/\/\*[\s\S]*?\*\//g, "");
  const parts: string[] = [];
  let start = 0;
  let paren = 0;
  let quote: string | null = null;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i] ?? "";
    if (quote !== null) {
      if (ch === "\\" && i + 1 < cleaned.length) {
        i += 1;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === "(") {
      paren += 1;
    } else if (ch === ")") {
      paren = Math.max(0, paren - 1);
    } else if (ch === ";" && paren === 0) {
      parts.push(cleaned.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(cleaned.slice(start));
  return parts;
}

function extractInlineBackgroundSurface(el: HTMLElement): HostSurface | null {
  const styleAttr = el.getAttribute("style");
  if (styleAttr && styleAttr.trim().length > 0) {
    let winningVal: string | null = null;
    let winningImportant = false;

    for (const decl of splitStyleDeclarations(styleAttr)) {
      const colonIdx = decl.indexOf(":");
      if (colonIdx <= 0) continue;
      const prop = decl.slice(0, colonIdx).trim().toLowerCase();
      if (prop !== "background" && prop !== "background-color") continue;
      const rawVal = decl.slice(colonIdx + 1).trim();
      if (!rawVal) continue;
      const isImportant = /!\s*important\s*$/i.test(rawVal);
      const val = rawVal.replace(/!\s*important\s*$/i, "").trim();
      if (!winningImportant || isImportant) {
        winningVal = val;
        winningImportant = isImportant;
      }
    }

    if (winningVal !== null) {
      const match = SURFACE_VAR_RE.exec(winningVal);
      return match?.[1] ? mapTokenNameToSurface(match[1]) : null;
    }
    return null;
  }

  const bgColor = el.style.getPropertyValue("background-color").trim();
  const bgColorMatch = bgColor ? SURFACE_VAR_RE.exec(bgColor) : null;
  if (bgColorMatch?.[1]) {
    return mapTokenNameToSurface(bgColorMatch[1]);
  }
  const bg = el.style.getPropertyValue("background").trim();
  const bgMatch = bg ? SURFACE_VAR_RE.exec(bg) : null;
  if (bgMatch?.[1]) {
    return mapTokenNameToSurface(bgMatch[1]);
  }
  return null;
}

/**
 * Resolves the nearest non-library painted ancestor's Helpra surface token (`bg`, `panel`,
 * `panel-strong`, `card-bg`, `card-in`). Prioritizes the browser's effective computed
 * `backgroundColor` matched against the 5 DS surface tokens (handling any declaration order,
 * whitespace in `var(...)`, or external CSS classes), with an inline-declaration fallback
 * for `forced-colors: active` and non-CSSOM environments such as jsdom.
 * Returns `null` immediately when a library surface container or explicit `data-surface`
 * ancestor already governs the cascade.
 */
export function resolveHostSurface(el: HTMLElement | null): HostSurface | null {
  if (!el) {
    return null;
  }

  const doc = el.ownerDocument;
  const view = doc?.defaultView ?? (typeof window !== "undefined" ? window : null);
  const isForcedColors =
    view !== null &&
    typeof view.matchMedia === "function" &&
    view.matchMedia("(forced-colors: active)").matches;

  let ancestor = el.parentElement;
  while (ancestor && ancestor !== doc?.documentElement) {
    if (isLibrarySurfaceHost(ancestor)) {
      return null;
    }

    if (!isForcedColors && view && typeof view.getComputedStyle === "function") {
      const cs = view.getComputedStyle(ancestor);
      const bg = parseColorRgb(cs.backgroundColor);
      if (bg !== null && bg[3] > 0) {
        let anyTokenResolved = false;
        for (const candidate of hostSurfaces) {
          const tokenRgb = parseColorRgb(cs.getPropertyValue(`--${candidate}`));
          if (tokenRgb !== null) {
            anyTokenResolved = true;
            if (tokenRgb[0] === bg[0] && tokenRgb[1] === bg[1] && tokenRgb[2] === bg[2]) {
              return candidate;
            }
          }
        }
        if (anyTokenResolved) {
          return null;
        }
        return extractInlineBackgroundSurface(ancestor);
      }
    }

    const inlineSurface = extractInlineBackgroundSurface(ancestor);
    if (inlineSurface !== null) {
      return inlineSurface;
    }

    ancestor = ancestor.parentElement;
  }

  return null;
}
