import type { AriaAttributes, CSSProperties, HTMLAttributes, ReactNode } from "react";
import { cx } from "../utils/cx.js";
import { sanitizeOwnedStyle } from "../utils/sanitize-owned-style.js";
import type {
  ForbiddenColorStyleProp,
  ForbiddenInteractionStyleProp,
  OwnedSurfaceStyle
} from "../utils/sanitize-owned-style.js";

export const badgeTones = ["neutral", "accent", "info", "success", "warning", "danger"] as const;
export type BadgeTone = (typeof badgeTones)[number];

export const badgeSizes = ["sm", "md"] as const;
export type BadgeSize = (typeof badgeSizes)[number];

export const badgePassiveRoles = ["note", "presentation", "none", "status"] as const;
export type BadgePassiveRole = (typeof badgePassiveRoles)[number];

export type BadgeOwnedStyle = OwnedSurfaceStyle<ForbiddenColorStyleProp | ForbiddenInteractionStyleProp>;

type PassiveBadgeAriaProps = Pick<
  AriaAttributes,
  "aria-atomic" | "aria-describedby" | "aria-hidden" | "aria-label" | "aria-labelledby" | "aria-live" | "aria-relevant"
>;

const validBadgeTones = new Set<string>(badgeTones);
const validBadgeSizes = new Set<string>(badgeSizes);
const allowedPassiveRoles = new Set<string>(badgePassiveRoles);
const allowedPassiveKeys = new Set<string>([
  "aria-atomic",
  "aria-describedby",
  "aria-hidden",
  "aria-label",
  "aria-labelledby",
  "aria-live",
  "aria-relevant",
  "dir",
  "hidden",
  "id",
  "lang",
  "title"
]);
const ownedDataKeys = new Set<string>(["data-size", "data-tone"]);

export interface BadgeProps extends PassiveBadgeAriaProps {
  readonly children: ReactNode;
  readonly className?: string | undefined;
  readonly dir?: "auto" | "ltr" | "rtl" | undefined;
  readonly dot?: boolean | undefined;
  readonly hidden?: boolean | undefined;
  readonly href?: never;
  readonly icon?: ReactNode | undefined;
  readonly id?: string | undefined;
  readonly lang?: string | undefined;
  readonly onClick?: never;
  readonly role?: BadgePassiveRole | undefined;
  readonly size?: BadgeSize | undefined;
  readonly style?: BadgeOwnedStyle | undefined;
  readonly title?: string | undefined;
  readonly tone?: BadgeTone | undefined;
  readonly [dataAttr: `data-${string}`]: string | number | boolean | undefined;
}

function filterPassiveBadgeProps(rawProps: Record<string, unknown>): HTMLAttributes<HTMLSpanElement> {
  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(rawProps)) {
    if (value === undefined) continue;
    if (allowedPassiveKeys.has(key)) {
      safe[key] = value;
      continue;
    }
    if (key === "role" && typeof value === "string" && allowedPassiveRoles.has(value.toLowerCase())) {
      safe[key] = value.toLowerCase();
      continue;
    }
    if (key.startsWith("data-") && !ownedDataKeys.has(key) && (typeof value === "string" || typeof value === "number" || typeof value === "boolean")) {
      safe[key] = value;
    }
  }
  return safe as HTMLAttributes<HTMLSpanElement>;
}

/**
 * Calm, strictly non-interactive pill badge (`<span>`) with 6 semantic tones, 2 sizes,
 * optional status dot or icon, strict passive attribute allowlist, zero decorative border,
 * zero shadow, and zero uppercase styling.
 */
export function Badge({
  children,
  className,
  dot = false,
  icon,
  size = "sm",
  style,
  tone = "neutral",
  ...props
}: BadgeProps) {
  const resolvedTone: BadgeTone = validBadgeTones.has(tone) ? tone : "neutral";
  const resolvedSize: BadgeSize = validBadgeSizes.has(size) ? size : "sm";
  const safeProps = filterPassiveBadgeProps(props as Record<string, unknown>);
  const safeStyle = sanitizeOwnedStyle(style as CSSProperties | undefined, {
    forbidColor: true,
    forbidInteraction: true
  });

  return (
    <span
      {...safeProps}
      className={cx("helpra-badge", `helpra-badge--${resolvedTone}`, `helpra-badge--${resolvedSize}`, className)}
      data-size={resolvedSize}
      data-tone={resolvedTone}
      style={safeStyle}
    >
      {dot ? <i aria-hidden="true" className="helpra-badge__dot" /> : null}
      {icon !== undefined ? (
        <span aria-hidden="true" className="helpra-badge__icon">
          {icon}
        </span>
      ) : null}
      {children}
    </span>
  );
}

export type StatusTone = Exclude<BadgeTone, "accent">;

export interface StatusBadgeProps extends Omit<BadgeProps, "tone"> {
  readonly tone?: StatusTone | undefined;
}

/**
 * @deprecated Prefer `Badge` directly. Kept as a thin compatibility alias.
 */
export function StatusBadge({ children, className, tone = "neutral", ...props }: StatusBadgeProps) {
  return (
    <Badge className={cx("helpra-status", className)} tone={tone} {...props}>
      {children}
    </Badge>
  );
}
