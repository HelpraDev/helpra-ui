import { ExternalLink, File, LockKeyhole, X } from "lucide-react";
import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../../primitives/utils/cx.js";

export type FileAttachmentStatus = "default" | "queued" | "uploading" | "done" | "failed" | "skipped";

export interface FileAttachmentCardProps extends HTMLAttributes<HTMLDivElement> {
  readonly action?: ReactNode | undefined;
  readonly icon?: ReactNode | undefined;
  readonly meta?: ReactNode | undefined;
  readonly name: string;
  readonly progress?: number | undefined;
  readonly status?: FileAttachmentStatus | undefined;
}

/**
 * Compact hug-content file attachment card (`width: fit-content; max-width: min(420px, 100%)`).
 */
export function FileAttachmentCard({
  action,
  className,
  icon,
  meta,
  name,
  progress,
  status = "default",
  ...props
}: FileAttachmentCardProps) {
  return (
    <div
      {...props}
      className={cx("helpra-file-card", `is-${status}`, className)}
      data-status={status}
    >
      <span aria-hidden="true" className="helpra-file-card__icon">
        {icon ?? <File size={16} strokeWidth={1.9} />}
      </span>
      <div className="helpra-file-card__main">
        <strong className="helpra-file-card__name">{name}</strong>
        {meta !== undefined && meta !== null ? (
          <small className="helpra-file-card__meta">{meta}</small>
        ) : null}
        {progress !== undefined ? (
          <progress className="helpra-file-card__progress" max={100} value={Math.min(100, Math.max(0, progress))} />
        ) : null}
      </div>
      {action !== undefined && action !== null ? (
        <div className="helpra-file-card__action">{action}</div>
      ) : null}
    </div>
  );
}

export interface EntityAttachmentCardProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  readonly denied?: boolean | undefined;
  readonly external?: boolean | undefined;
  readonly href?: string | undefined;
  readonly icon?: ReactNode | undefined;
  readonly kindLabel: string;
  readonly meta?: readonly string[] | undefined;
  readonly onNavigate?: (() => void) | undefined;
  readonly onRemove?: (() => void) | undefined;
  readonly removeLabel?: string | undefined;
  readonly subtitle?: ReactNode | undefined;
  readonly title: ReactNode;
}

/**
 * Pure generic entity attachment preview card (zero domain/contracts DTO dependencies).
 */
export function EntityAttachmentCard({
  className,
  denied = false,
  external = false,
  href,
  icon,
  kindLabel,
  meta,
  onNavigate,
  onRemove,
  removeLabel = "Убрать вложение",
  subtitle,
  title,
  ...props
}: EntityAttachmentCardProps) {
  const isActionable = !denied && (href !== undefined || onNavigate !== undefined);
  const resolvedIcon = denied ? <LockKeyhole size={16} strokeWidth={1.9} /> : icon ?? <File size={16} strokeWidth={1.9} />;

  const inner = (
    <>
      <span aria-hidden="true" className="helpra-entity-card__icon">
        {resolvedIcon}
      </span>
      <span className="helpra-entity-card__content">
        <span className="helpra-entity-card__kind">{kindLabel}</span>
        <strong className="helpra-entity-card__title">{title}</strong>
        {subtitle !== undefined && subtitle !== null ? (
          <small className="helpra-entity-card__subtitle">{subtitle}</small>
        ) : null}
        {meta && meta.length > 0 ? (
          <span className="helpra-entity-card__meta">
            {meta.map((entry) => (
              <span key={entry}>{entry}</span>
            ))}
          </span>
        ) : null}
      </span>
      {external && !denied ? (
        <ExternalLink aria-hidden="true" className="helpra-entity-card__external" size={14} strokeWidth={1.9} />
      ) : null}
    </>
  );

  const cardClasses = cx(
    "helpra-entity-card",
    denied && "is-denied",
    isActionable && "is-actionable",
    onRemove !== undefined && "has-remove",
    className
  );

  const body =
    !denied && href !== undefined ? (
      <a
        {...props}
        className={cardClasses}
        href={href}
        rel={external ? "noopener noreferrer" : undefined}
        target={external ? "_blank" : undefined}
      >
        {inner}
      </a>
    ) : !denied && onNavigate !== undefined ? (
      <button {...props} className={cardClasses} onClick={onNavigate} type="button">
        {inner}
      </button>
    ) : (
      <article {...props} className={cardClasses} data-access={denied ? "denied" : "allowed"}>
        {inner}
      </article>
    );

  if (onRemove === undefined) {
    return body;
  }

  return (
    <div className="helpra-entity-card-wrap">
      {body}
      <button
        aria-label={removeLabel}
        className="helpra-entity-card__remove"
        onClick={onRemove}
        title={removeLabel}
        type="button"
      >
        <X aria-hidden="true" size={14} strokeWidth={2} />
      </button>
    </div>
  );
}
