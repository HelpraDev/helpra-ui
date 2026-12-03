import { forwardRef, useRef } from "react";
import type { ButtonHTMLAttributes, CSSProperties } from "react";
import { cx } from "../utils/cx.js";
import { useMergedRef } from "../utils/merge-refs.js";
import { sanitizeOwnedStyle } from "../utils/sanitize-owned-style.js";
import type { ForbiddenColorStyleProp, OwnedSurfaceStyle } from "../utils/sanitize-owned-style.js";
import { useAutoHostSurface } from "../utils/use-auto-host-surface.js";

export const buttonVariants = ["primary", "secondary", "ghost", "danger"] as const;
export type ButtonVariant = (typeof buttonVariants)[number];

export const buttonSizes = ["sm", "md", "lg"] as const;
export type ButtonSize = (typeof buttonSizes)[number];

export type ButtonOwnedStyle = OwnedSurfaceStyle<ForbiddenColorStyleProp>;

const validButtonVariants = new Set<string>(buttonVariants);
const validButtonSizes = new Set<string>(buttonSizes);

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "style"> {
  readonly size?: ButtonSize | undefined;
  readonly style?: ButtonOwnedStyle | undefined;
  readonly variant?: ButtonVariant | undefined;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, size = "md", style, type = "button", variant = "primary", ...props },
  ref
) {
  const resolvedVariant: ButtonVariant = validButtonVariants.has(variant) ? variant : "primary";
  const resolvedSize: ButtonSize = validButtonSizes.has(size) ? size : "md";
  const safeStyle = sanitizeOwnedStyle(style as CSSProperties | undefined, { forbidColor: true });
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const setMergedRef = useMergedRef(buttonRef, ref);
  const hostSurface = useAutoHostSurface(buttonRef);

  return (
    <button
      {...props}
      className={cx("helpra-button", `helpra-button--${resolvedVariant}`, `helpra-button--${resolvedSize}`, className)}
      data-helpra-host-surface={hostSurface ?? undefined}
      data-size={resolvedSize}
      data-variant={resolvedVariant}
      ref={setMergedRef}
      style={safeStyle}
      type={type}
    />
  );
});
