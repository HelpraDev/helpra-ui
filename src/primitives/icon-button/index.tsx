import { forwardRef } from "react";
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";
import { cx } from "../utils/cx.js";
import { sanitizeOwnedStyle } from "../utils/sanitize-owned-style.js";
import type { ForbiddenColorStyleProp, OwnedSurfaceStyle } from "../utils/sanitize-owned-style.js";

export const iconButtonVariants = ["ghost", "secondary", "danger"] as const;
export type IconButtonVariant = (typeof iconButtonVariants)[number];

export const iconButtonSizes = ["sm", "md"] as const;
export type IconButtonSize = (typeof iconButtonSizes)[number];

export type IconButtonOwnedStyle = OwnedSurfaceStyle<ForbiddenColorStyleProp>;

const validVariants = new Set<string>(iconButtonVariants);
const validSizes = new Set<string>(iconButtonSizes);

export interface IconButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label" | "children" | "style"> {
  readonly "aria-label": string;
  readonly icon: ReactNode;
  readonly pressed?: boolean | undefined;
  readonly size?: IconButtonSize | undefined;
  readonly style?: IconButtonOwnedStyle | undefined;
  readonly variant?: IconButtonVariant | undefined;
}

/**
 * Compact square icon-only button requiring a mandatory `aria-label` in TypeScript.
 * `secondary` and `danger` variants inherit nearest-surface elevation with `var(--shadow-lift)`;
 * `ghost` stays shadowless and uses `--selectable-selected-bg` when pressed.
 */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  {
    "aria-label": ariaLabel,
    "aria-pressed": ariaPressed,
    className,
    icon,
    pressed,
    size = "md",
    style,
    title,
    type = "button",
    variant = "ghost",
    ...props
  },
  ref
) {
  const resolvedVariant: IconButtonVariant = validVariants.has(variant) ? variant : "ghost";
  const resolvedSize: IconButtonSize = validSizes.has(size) ? size : "md";
  const safeStyle = sanitizeOwnedStyle(style as CSSProperties | undefined, { forbidColor: true });
  const resolvedPressed = pressed !== undefined ? pressed : ariaPressed;
  const isPressed = resolvedPressed === true || resolvedPressed === "true";

  return (
    <button
      {...props}
      aria-label={ariaLabel}
      aria-pressed={resolvedPressed}
      className={cx(
        "helpra-icon-button",
        `helpra-icon-button--${resolvedVariant}`,
        `helpra-icon-button--${resolvedSize}`,
        isPressed && "is-pressed",
        className
      )}
      data-size={resolvedSize}
      data-variant={resolvedVariant}
      ref={ref}
      style={safeStyle}
      title={title ?? ariaLabel}
      type={type}
    >
      <span aria-hidden="true" className="helpra-icon-button__icon">
        {icon}
      </span>
    </button>
  );
});
