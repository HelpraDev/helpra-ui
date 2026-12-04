import { createContext, forwardRef, useContext } from "react";
import type { CSSProperties, HTMLAttributes } from "react";
import { cx } from "../utils/cx.js";
import { sanitizeOwnedStyle } from "../utils/sanitize-owned-style.js";
import type { ForbiddenColorStyleProp, OwnedSurfaceStyle } from "../utils/sanitize-owned-style.js";

export const floatingBarSurfaces = ["panel", "panel-strong", "float"] as const;
export type FloatingBarSurface = (typeof floatingBarSurfaces)[number];

export const floatingBarElevations = ["lift", "overlay", "fab"] as const;
export type FloatingBarElevation = (typeof floatingBarElevations)[number];

export const floatingBarOrientations = ["horizontal", "vertical"] as const;
export type FloatingBarOrientation = (typeof floatingBarOrientations)[number];

export type FloatingBarOwnedStyle = OwnedSurfaceStyle<ForbiddenColorStyleProp>;

const validSurfaces = new Set<string>(floatingBarSurfaces);
const validElevations = new Set<string>(floatingBarElevations);
const validOrientations = new Set<string>(floatingBarOrientations);

const FloatingBarOrientationContext = createContext<FloatingBarOrientation>("horizontal");

export interface FloatingBarProps extends Omit<HTMLAttributes<HTMLDivElement>, "style"> {
  readonly elevation?: FloatingBarElevation | undefined;
  readonly orientation?: FloatingBarOrientation | undefined;
  readonly style?: FloatingBarOwnedStyle | undefined;
  readonly surface?: FloatingBarSurface | undefined;
}

export type FloatingPillProps = FloatingBarProps;

/**
 * Floating toolbar container with nearest-surface elevation (`--shadow-lift` or `--shadow-overlay`),
 * zero borders, and strict enum surface/elevation/orientation contracts.
 */
export const FloatingBar = forwardRef<HTMLDivElement, FloatingBarProps>(function FloatingBar(
  {
    children,
    className,
    elevation = "overlay",
    orientation = "horizontal",
    role,
    style,
    surface = "panel-strong",
    ...props
  },
  ref
) {
  const resolvedSurface: FloatingBarSurface = validSurfaces.has(surface) ? surface : "panel-strong";
  const resolvedElevation: FloatingBarElevation = validElevations.has(elevation) ? elevation : "overlay";
  const resolvedOrientation: FloatingBarOrientation = validOrientations.has(orientation)
    ? orientation
    : "horizontal";
  const safeStyle = sanitizeOwnedStyle(style as CSSProperties | undefined, { forbidColor: true });

  return (
    <FloatingBarOrientationContext.Provider value={resolvedOrientation}>
      <div
        {...props}
        aria-orientation={role === "toolbar" ? resolvedOrientation : props["aria-orientation"]}
        className={cx(
          "helpra-floating-bar",
          `helpra-floating-bar--${resolvedSurface}`,
          `helpra-floating-bar--${resolvedElevation}`,
          `helpra-floating-bar--${resolvedOrientation}`,
          className
        )}
        data-elevation={resolvedElevation}
        data-orientation={resolvedOrientation}
        data-surface={resolvedSurface}
        ref={ref}
        role={role}
        style={safeStyle}
      >
        {children}
      </div>
    </FloatingBarOrientationContext.Provider>
  );
});

/**
 * Pill-shaped floating control capsule for canvas controls and compact floating toolbars.
 */
export const FloatingPill = forwardRef<HTMLDivElement, FloatingPillProps>(function FloatingPill(
  { className, ...props },
  ref
) {
  return <FloatingBar {...props} className={cx("helpra-floating-pill", className)} ref={ref} />;
});

export interface FloatingBarDividerProps extends Omit<HTMLAttributes<HTMLSpanElement>, "children"> {
  readonly orientation?: FloatingBarOrientation | undefined;
}

/**
 * 1px `--hairline` divider inside `FloatingBar` or `FloatingPill`.
 * Defaults perpendicular to the enclosing bar orientation (`vertical` in horizontal bars,
 * `horizontal` in vertical bars) while allowing an explicit `orientation` prop to override
 * both `aria-orientation` and visual geometry.
 */
export function FloatingBarDivider({ className, orientation, ...props }: FloatingBarDividerProps) {
  const barOrientation = useContext(FloatingBarOrientationContext);
  const defaultOrientation: FloatingBarOrientation = barOrientation === "vertical" ? "horizontal" : "vertical";
  const resolvedOrientation: FloatingBarOrientation =
    orientation !== undefined && validOrientations.has(orientation) ? orientation : defaultOrientation;

  return (
    <span
      {...props}
      aria-orientation={resolvedOrientation}
      className={cx(
        "helpra-floating-bar__divider",
        `helpra-floating-bar__divider--${resolvedOrientation}`,
        className
      )}
      data-orientation={resolvedOrientation}
      role="separator"
    />
  );
}
