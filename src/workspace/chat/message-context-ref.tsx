import { MessageSquare } from "lucide-react";
import type { MouseEvent, ReactNode } from "react";
import { cx } from "../../primitives/utils/cx.js";

export type MessageContextRefState = "open" | "done" | "neutral";

export interface MessageContextRefProps {
  readonly actor: ReactNode;
  readonly className?: string | undefined;
  readonly href?: string | undefined;
  readonly icon?: ReactNode | undefined;
  /** Inline/follow-up mode keeps `.hq-ref__curve` always visible with tight 4-5px gap to message text. */
  readonly inline?: boolean | undefined;
  readonly onClick?: (() => void) | undefined;
  readonly state?: MessageContextRefState | undefined;
  readonly title: ReactNode;
}

/**
 * Pure presentational thread-reply context reference (`.hq-ref`).
 * Zero fill, zero shadow, always renders `.hq-ref__curve` on the left.
 */
export function MessageContextRef({
  actor,
  className,
  href,
  icon,
  inline = false,
  onClick,
  state = "open",
  title
}: MessageContextRefProps) {
  const content = (
    <>
      <span aria-hidden="true" className="hq-ref__curve" />
      <span aria-hidden="true" className="hq-ref__icon">
        {icon ?? <MessageSquare size={14} strokeWidth={1.9} />}
      </span>
      <span className="hq-ref__who">{actor}</span>
      <span aria-hidden="true" className="hq-ref__sep">
        ·
      </span>
      <span className="hq-ref__title">{title}</span>
    </>
  );

  const classes = cx("hq-ref", `is-${state}`, inline && "is-inline", className);

  function handleAnchorClick(event: MouseEvent<HTMLAnchorElement>): void {
    if (onClick === undefined) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onClick();
  }

  if (href !== undefined) {
    return (
      <a className={classes} href={href} onClick={handleAnchorClick}>
        {content}
      </a>
    );
  }

  if (onClick !== undefined) {
    return (
      <button className={classes} onClick={onClick} type="button">
        {content}
      </button>
    );
  }

  return <div className={classes}>{content}</div>;
}
