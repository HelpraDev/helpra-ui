import { AlertCircle, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { forwardRef, useRef } from "react";
import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../utils/cx.js";
import { useMergedRef } from "../utils/merge-refs.js";
import { useAutoHostSurface } from "../utils/use-auto-host-surface.js";

export const noticeTones = ["neutral", "info", "success", "warning", "danger"] as const;
export type NoticeTone = (typeof noticeTones)[number];

const validNoticeTones = new Set<string>(noticeTones);

export interface NoticeProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  readonly action?: ReactNode | undefined;
  readonly children?: ReactNode | undefined;
  readonly icon?: ReactNode | undefined;
  readonly title?: ReactNode | undefined;
  readonly tone?: NoticeTone | undefined;
}

function defaultNoticeIcon(tone: NoticeTone): ReactNode {
  if (tone === "danger") {
    return <AlertCircle aria-hidden="true" size={16} strokeWidth={1.9} />;
  }
  if (tone === "warning") {
    return <AlertTriangle aria-hidden="true" size={16} strokeWidth={1.9} />;
  }
  if (tone === "success") {
    return <CheckCircle2 aria-hidden="true" size={16} strokeWidth={1.9} />;
  }
  return <Info aria-hidden="true" size={16} strokeWidth={1.9} />;
}

export const Notice = forwardRef<HTMLDivElement, NoticeProps>(function Notice(
  {
    action,
    children,
    className,
    icon,
    role,
    title,
    tone = "neutral",
    ...props
  },
  forwardedRef
) {
  const resolvedTone: NoticeTone = validNoticeTones.has(tone) ? tone : "neutral";
  const resolvedRole = role ?? (resolvedTone === "danger" ? "alert" : "status");
  const noticeRef = useRef<HTMLDivElement | null>(null);
  const setMergedRef = useMergedRef(noticeRef, forwardedRef);
  const hostSurface = useAutoHostSurface(noticeRef);

  return (
    <div
      {...props}
      className={cx("helpra-notice", `helpra-notice--${resolvedTone}`, className)}
      data-helpra-host-surface={hostSurface ?? undefined}
      data-tone={resolvedTone}
      ref={setMergedRef}
      role={resolvedRole}
    >
      <span aria-hidden="true" className="helpra-notice__icon">
        {icon ?? defaultNoticeIcon(resolvedTone)}
      </span>
      <div className="helpra-notice__copy">
        {title !== undefined && title !== null ? <strong className="helpra-notice__title">{title}</strong> : null}
        {children !== undefined && children !== null ? <div className="helpra-notice__body">{children}</div> : null}
      </div>
      {action !== undefined && action !== null ? <div className="helpra-notice__action">{action}</div> : null}
    </div>
  );
});

/** Alias for `Notice` matching inline alert terminology. */
export const InlineAlert = Notice;
export type InlineAlertProps = NoticeProps;

export interface SourceBannerProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  readonly action?: ReactNode | undefined;
  readonly badge?: ReactNode | undefined;
  readonly description?: ReactNode | undefined;
  readonly source: ReactNode;
  readonly timestamp?: ReactNode | undefined;
}

export function SourceBanner({
  action,
  badge,
  className,
  description,
  source,
  timestamp,
  ...props
}: SourceBannerProps) {
  return (
    <div {...props} className={cx("helpra-source-banner", className)}>
      <div className="helpra-source-banner__who">
        {badge !== undefined && badge !== null ? (
          <span className="helpra-source-banner__badge">{badge}</span>
        ) : null}
        <strong className="helpra-source-banner__source">{source}</strong>
        {description !== undefined && description !== null ? (
          <span className="helpra-source-banner__description">{description}</span>
        ) : null}
      </div>
      {action !== undefined && action !== null ? (
        <div className="helpra-source-banner__action">{action}</div>
      ) : null}
      {timestamp !== undefined && timestamp !== null ? (
        <span className="helpra-source-banner__time">{timestamp}</span>
      ) : null}
    </div>
  );
}
