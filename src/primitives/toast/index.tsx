import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { forwardRef } from "react";
import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { cx } from "../utils/cx.js";
import { useHelpraLabels } from "../utils/labels.js";
import { sanitizeOwnedStyle } from "../utils/sanitize-owned-style.js";
import type { ForbiddenColorStyleProp, OwnedSurfaceStyle } from "../utils/sanitize-owned-style.js";

export const toastTones = ["neutral", "info", "success", "warning", "danger"] as const;
export type ToastTone = (typeof toastTones)[number];

export const toastRegionPositions = ["bottom-end", "bottom-center", "top-end", "top-center"] as const;
export type ToastRegionPosition = (typeof toastRegionPositions)[number];

export type ToastOwnedStyle = OwnedSurfaceStyle<ForbiddenColorStyleProp>;

const validToastTones = new Set<string>(toastTones);
const validPositions = new Set<string>(toastRegionPositions);

export interface ToastProps extends Omit<HTMLAttributes<HTMLDivElement>, "style" | "title"> {
  readonly action?: ReactNode | undefined;
  readonly description?: ReactNode | undefined;
  readonly dismissLabel?: string | undefined;
  readonly icon?: ReactNode | undefined;
  readonly onDismiss?: (() => void) | undefined;
  readonly style?: ToastOwnedStyle | undefined;
  readonly title: ReactNode;
  readonly tone?: ToastTone | undefined;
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
    className,
    description,
    dismissLabel,
    icon,
    onDismiss,
    role,
    style,
    title,
    tone = "neutral",
    ...props
  },
  ref
) {
  const labels = useHelpraLabels();
  const resolvedTone: ToastTone = validToastTones.has(tone) ? tone : "neutral";
  const resolvedRole = role ?? (resolvedTone === "danger" || resolvedTone === "warning" ? "alert" : "status");
  const resolvedAriaLive = ariaLive ?? (resolvedRole === "alert" ? "assertive" : "polite");
  const safeStyle = sanitizeOwnedStyle(style as CSSProperties | undefined, { forbidColor: true });

  return (
    <div
      {...props}
      aria-atomic={ariaAtomic ?? true}
      aria-live={resolvedAriaLive}
      className={cx("helpra-toast", `helpra-toast--${resolvedTone}`, className)}
      data-tone={resolvedTone}
      ref={ref}
      role={resolvedRole}
      style={safeStyle}
    >
      <span aria-hidden="true" className="helpra-toast__icon">
        {icon ?? defaultToastIcon(resolvedTone)}
      </span>
      <div className="helpra-toast__copy">
        <strong className="helpra-toast__title">{title}</strong>
        {description !== undefined && description !== null ? (
          <div className="helpra-toast__description">{description}</div>
        ) : null}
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
});

export interface ToastRegionProps extends HTMLAttributes<HTMLElement> {
  readonly label?: string | undefined;
  readonly position?: ToastRegionPosition | undefined;
}

/**
 * Fixed live notification container hosting stacked `Toast` items.
 */
export const ToastRegion = forwardRef<HTMLElement, ToastRegionProps>(function ToastRegion(
  { children, className, label = "Уведомления", position = "bottom-end", ...props },
  ref
) {
  const resolvedPosition: ToastRegionPosition = validPositions.has(position) ? position : "bottom-end";
  return (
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
});
