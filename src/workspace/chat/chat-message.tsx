import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import type { HTMLAttributes, ReactNode } from "react";
import { copyText } from "../../primitives/utils/copy-text.js";
import { cx } from "../../primitives/utils/cx.js";
import { useHelpraLabels } from "../../primitives/utils/labels.js";

export type ChatMessageTone = "incoming" | "outgoing" | "peer" | "system";

export interface ChatMessageProps extends HTMLAttributes<HTMLElement> {
  readonly attachments?: ReactNode | undefined;
  readonly author?: ReactNode | undefined;
  readonly avatar?: ReactNode | undefined;
  readonly children?: ReactNode | undefined;
  readonly contextRef?: ReactNode | undefined;
  readonly copyValue?: string | undefined;
  readonly footer?: ReactNode | undefined;
  readonly meta?: ReactNode | undefined;
  readonly status?: ReactNode | undefined;
  readonly time?: ReactNode | undefined;
  readonly tone?: ChatMessageTone | undefined;
}

export function ChatMessage({
  attachments,
  author,
  avatar,
  children,
  className,
  contextRef,
  copyValue,
  footer,
  meta,
  status,
  time,
  tone = "incoming",
  ...props
}: ChatMessageProps) {
  const labels = useHelpraLabels();
  const [copied, setCopied] = useState(false);
  const isOutgoing = tone === "outgoing";

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function handleCopy(): Promise<void> {
    if (!copyValue) return;
    const ok = await copyText(copyValue);
    if (ok) setCopied(true);
  }

  return (
    <article
      {...props}
      className={cx(
        "helpra-chat-message-row",
        `is-${tone}`,
        isOutgoing && "is-right",
        className
      )}
      data-tone={tone}
    >
      {avatar !== undefined && avatar !== null ? <div className="helpra-chat-message__avatar">{avatar}</div> : null}
      <div className={cx("helpra-chat-message", isOutgoing && "is-right")}>
        {author !== undefined && author !== null ? (
          <div className="helpra-chat-message__author">{author}</div>
        ) : null}
        {contextRef}
        {children !== undefined && children !== null ? (
          <div className="helpra-chat-message__bubble">
            <div className="helpra-chat-message__content">{children}</div>
            {time !== undefined || status !== undefined || copyValue !== undefined ? (
              <span className="helpra-chat-message__inline-meta">
                {time !== undefined && time !== null ? (
                  <time className="helpra-chat-message__time">{time}</time>
                ) : null}
                {status !== undefined && status !== null ? (
                  <span className="helpra-chat-message__status">{status}</span>
                ) : null}
                {copyValue !== undefined ? (
                  <button
                    aria-label={copied ? labels.copied : labels.copy}
                    className="helpra-chat-message__copy"
                    onClick={() => void handleCopy()}
                    title={copied ? labels.copied : labels.copy}
                    type="button"
                  >
                    {copied ? <Check aria-hidden="true" size={13} strokeWidth={2.2} /> : <Copy aria-hidden="true" size={13} strokeWidth={1.9} />}
                  </button>
                ) : null}
              </span>
            ) : null}
          </div>
        ) : null}
        {attachments !== undefined && attachments !== null ? (
          <div className="helpra-chat-message__attachments">{attachments}</div>
        ) : null}
        {meta !== undefined && meta !== null ? <div className="helpra-chat-message__meta">{meta}</div> : null}
        {footer}
      </div>
    </article>
  );
}

export interface ChatThreadDateProps {
  readonly children: ReactNode;
  readonly className?: string | undefined;
  readonly dateTime?: string | undefined;
}

export function ChatThreadDate({ children, className, dateTime }: ChatThreadDateProps) {
  return (
    <time className={cx("helpra-chat-thread-date", className)} dateTime={dateTime}>
      {children}
    </time>
  );
}
