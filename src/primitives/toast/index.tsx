import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { forwardRef } from "react";
import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { createPortal } from "react-dom";
import { cx } from "../utils/cx.js";
import { useHelpraLabels } from "../utils/labels.js";
import { sanitizeOwnedStyle } from "../utils/sanitize-owned-style.js";
import type { ForbiddenColorStyleProp, OwnedSurfaceStyle } from "../utils/sanitize-owned-style.js";

export const toastTones = ["neutral", "info", "success", "warning", "danger"] as const;
export type ToastTone = (typeof toastTones)[number];

export const toastRegionPositions = ["bottom-end", "bottom-center", "top-end", "top-center"] as const;
export type ToastRegionPosition = (typeof toastRegionPositions)[number];

export type ToastOwnedStyle = OwnedSurfaceStyle<ForbiddenColorStyleProp>;
export type ToastVariant = "default" | "compact";
export type ToastSurface = "float" | "panel";
export type ToastElevation = "overlay" | "lift";

const validToastTones = new Set<string>(toastTones);
const validPositions = new Set<string>(toastRegionPositions);

export interface ToastProps extends Omit<HTMLAttributes<HTMLDivElement>, "style" | "title"> {
  readonly action?: ReactNode | undefined;
  readonly description?: ReactNode | undefined;
  readonly dismissLabel?: string | undefined;
  readonly elevation?: ToastElevation | undefined;
  readonly icon?: ReactNode | undefined;
  readonly onDismiss?: (() => void) | undefined;
  readonly portalContainer?: HTMLElement | null | undefined;
  readonly style?: ToastOwnedStyle | undefined;
  readonly surface?: ToastSurface | undefined;
  readonly title?: ReactNode | undefined;
  readonly tone?: ToastTone | undefined;
  readonly variant?: ToastVariant | undefined;
}

function defaultToastIcon(tone: ToastTone): ReactNode {
  if (tone === "danger") {
    return <AlertCircle aria-hidden="true" size={16} strokeWidth={2} />;
  }
  if (tone === "warning") {
    return <AlertTriangle aria-hidden="true" size={16} strokeWidth={2} />;
  }
  if (tone === "success") {
    return <CheckCircle2 aria-hidden="true" size={16} strokeWidth={2} />;
  }
  return <Info aria-hidden="true" size={16} strokeWidth={2} />;
}

/**
 * Elevated notification toast using canonical `--toast-bg`/`--toast-ink` inverted contrast,
 * `--shadow-overlay`, `--radius-card`, and live-region semantics (`status` / `alert`).
 */
export const Toast = forwardRef<HTMLDivElement, ToastProps>(function Toast(
  {
    action,
    "aria-atomic": ariaAtomic,
    "aria-live": ariaLive,
    children,
    className,
    description,
    dismissLabel,
    elevation = "overlay",
    icon,
    onDismiss,
    portalContainer,
    role,
    style,
    surface = "float",
    title,
    tone = "neutral",
    variant = "default",
    ...props
  },
  ref
) {
  const labels = useHelpraLabels();
  const resolvedTone: ToastTone = validToastTones.has(tone) ? tone : "neutral";
  const resolvedRole = role ?? (resolvedTone === "danger" || resolvedTone === "warning" ? "alert" : "status");
  const resolvedAriaLive = ariaLive ?? (resolvedRole === "alert" ? "assertive" : "polite");
  const safeStyle = sanitizeOwnedStyle(style as CSSProperties | undefined, { forbidColor: true });
  const resolvedIcon = icon ?? (variant === "default" ? defaultToastIcon(resolvedTone) : null);

  const toast = (
    <div
      {...props}
      aria-atomic={ariaAtomic ?? true}
      aria-live={resolvedAriaLive}
      className={cx("helpra-toast", `helpra-toast--${resolvedTone}`, variant === "compact" && "helpra-toast--compact", className)}
      data-elevation={elevation}
      data-surface={variant === "compact" ? surface : undefined}
      data-tone={resolvedTone}
      ref={ref}
      role={resolvedRole}
      style={safeStyle}
    >
      {resolvedIcon !== null ? <span aria-hidden="true" className="helpra-toast__icon">{resolvedIcon}</span> : null}
      <div className="helpra-toast__copy">
        {title !== undefined && title !== null ? <strong className="helpra-toast__title">{title}</strong> : null}
        {description !== undefined && description !== null ? (
          <div className="helpra-toast__description">{description}</div>
        ) : null}
        {children}
      </div>
      {action !== undefined && action !== null ? <div className="helpra-toast__action">{action}</div> : null}
      {onDismiss !== undefined ? (
        <button
          aria-label={dismissLabel ?? labels.closeDialog}
          className="helpra-toast__dismiss"
          onClick={onDismiss}
          type="button"
        >
          <X aria-hidden="true" size={14} strokeWidth={2.2} />
        </button>
      ) : null}
    </div>
  );
  return portalContainer ? createPortal(toast, portalContainer) : toast;
});

export interface ToastRegionProps extends HTMLAttributes<HTMLElement> {
  readonly label?: string | undefined;
  readonly portalContainer?: HTMLElement | null | undefined;
  readonly position?: ToastRegionPosition | undefined;
}

/**
 * Fixed live notification container hosting stacked `Toast` items.
 */
export const ToastRegion = forwardRef<HTMLElement, ToastRegionProps>(function ToastRegion(
  { children, className, label = "Уведомления", portalContainer, position = "bottom-end", ...props },
  ref
) {
  const resolvedPosition: ToastRegionPosition = validPositions.has(position) ? position : "bottom-end";
  const region = (
    <section
      {...props}
      aria-label={label}
      className={cx("helpra-toast-region", `helpra-toast-region--${resolvedPosition}`, className)}
      data-position={resolvedPosition}
      ref={ref}
      role="region"
    >
      {children}
    </section>
  );
  return portalContainer ? createPortal(region, portalContainer) : region;
});
