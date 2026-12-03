import type { ReactNode } from "react";
import { cx } from "../../primitives/utils/cx.js";

export interface MessageReactionItem {
  readonly count: number;
  readonly emoji: string;
  readonly label?: string | undefined;
  readonly reacted?: boolean | undefined;
}

export interface MessageReactionsProps {
  readonly addControl?: ReactNode | undefined;
  readonly className?: string | undefined;
  readonly items: readonly MessageReactionItem[];
  readonly onToggle?: ((emoji: string) => void) | undefined;
}

export function MessageReactions({ addControl, className, items, onToggle }: MessageReactionsProps) {
  if (items.length === 0 && addControl === undefined) {
    return null;
  }

  return (
    <div className={cx("helpra-reactions", className)} role="group">
      {items.map((item) => {
        const ariaLabel = item.label ?? `${item.emoji} (${item.count})`;
        return (
          <button
            aria-label={ariaLabel}
            aria-pressed={Boolean(item.reacted)}
            className={cx("helpra-reaction", item.reacted && "is-reacted")}
            key={item.emoji}
            onClick={() => onToggle?.(item.emoji)}
            type="button"
          >
            <span aria-hidden="true" className="helpra-reaction__emoji">
              {item.emoji}
            </span>
            <span className="helpra-reaction__count">{item.count}</span>
          </button>
        );
      })}
      {addControl}
    </div>
  );
}
