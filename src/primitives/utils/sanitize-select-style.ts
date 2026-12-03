import type { CSSProperties } from "react";
import { sanitizeOwnedStyle } from "./sanitize-owned-style.js";
import type { OwnedSurfaceStyle } from "./sanitize-owned-style.js";

export type SelectOwnedStyle = OwnedSurfaceStyle;

export function sanitizeSelectStyle(style: CSSProperties | undefined): CSSProperties | undefined {
  return sanitizeOwnedStyle(style);
}
