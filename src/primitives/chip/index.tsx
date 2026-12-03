import { forwardRef } from "react";
import type { ButtonHTMLAttributes, CSSProperties, ForwardedRef, ReactNode } from "react";
import { cx } from "../utils/cx.js";
import { sanitizeOwnedStyle } from "../utils/sanitize-owned-style.js";
import type { ForbiddenColorStyleProp, OwnedSurfaceStyle } from "../utils/sanitize-owned-style.js";

export const chipSizes = ["sm", "md"] as const;
export type ChipSize = (typeof chipSizes)[number];

export const chipShapes = ["pill", "rounded"] as const;
export type ChipShape = (typeof chipShapes)[number];

export type ChipOwnedStyle = OwnedSurfaceStyle<ForbiddenColorStyleProp>;

const validChipSizes = new Set<string>(chipSizes);
const validChipShapes = new Set<string>(chipShapes);

interface ChipBaseProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "style" | "type"> {
  readonly children: ReactNode;
  readonly count?: number | undefined;
  readonly leadingIcon?: ReactNode | undefined;
  readonly selected?: boolean | undefined;
  readonly shape?: ChipShape | undefined;
  readonly size?: ChipSize | undefined;
  readonly style?: ChipOwnedStyle | undefined;
}

export type FilterChipProps = Omit<ChipBaseProps, "aria-pressed">;
export type ActionChipProps = ChipBaseProps;

interface ChipRenderOptions {
  readonly isToggle: boolean;
  readonly kindClass: string;
}

function renderChip(
  {
    "aria-pressed": ariaPressed,
    children,
    className,
    count,
    leadingIcon,
    selected,
    shape = "pill",
    size = "md",
    style,
    ...props
  }: ChipBaseProps,
  ref: ForwardedRef<HTMLButtonElement>,
  { isToggle, kindClass }: ChipRenderOptions
) {
  const resolvedSize: ChipSize = validChipSizes.has(size) ? size : "md";
  const resolvedShape: ChipShape = validChipShapes.has(shape) ? shape : "pill";
  const safeStyle = sanitizeOwnedStyle(style as CSSProperties | undefined, { forbidColor: true });
  const isSelected = Boolean(selected);
  const resolvedAriaPressed = isToggle
    ? isSelected
    : ariaPressed !== undefined
      ? ariaPressed
      : selected !== undefined
        ? isSelected
        : undefined;

  return (
    <button
      {...props}
      aria-pressed={resolvedAriaPressed}
      className={cx(
        "helpra-chip",
        kindClass,
        `helpra-chip--${resolvedSize}`,
        `helpra-chip--${resolvedShape}`,
        isSelected && "is-selected",
        className
      )}
      data-selected={isSelected ? "true" : undefined}
      data-shape={resolvedShape}
      data-size={resolvedSize}
      ref={ref}
      style={safeStyle}
      type="button"
    >
      {leadingIcon !== undefined && leadingIcon !== null ? (
        <span aria-hidden="true" className="helpra-chip__icon">
          {leadingIcon}
        </span>
      ) : null}
      <span className="helpra-chip__label">{children}</span>
      {count !== undefined ? <span className="helpra-chip__count">{count}</span> : null}
    </button>
  );
}

/**
 * Toggleable filter chip (`<button type="button" aria-pressed>`) with inherited nearest-surface fill,
 * canonical `--shadow-lift`, zero selection border, and high-contrast support.
 */
export const FilterChip = forwardRef<HTMLButtonElement, FilterChipProps>(function FilterChip(props, ref) {
  return renderChip(props, ref, { isToggle: true, kindClass: "helpra-filter-chip" });
});

/**
 * Actionable suggestion/quick-action chip (`<button type="button">`) with inherited nearest-surface fill
 * and canonical `--shadow-lift`.
 */
export const ActionChip = forwardRef<HTMLButtonElement, ActionChipProps>(function ActionChip(props, ref) {
  return renderChip(props, ref, { isToggle: false, kindClass: "helpra-action-chip" });
});
