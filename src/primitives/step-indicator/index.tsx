import type { HTMLAttributes } from "react";
import { cx } from "../utils/cx.js";
import { useHelpraLabels } from "../utils/labels.js";

export interface StepIndicatorProps extends HTMLAttributes<HTMLSpanElement> {
  readonly current: number;
  readonly label?: string | false | undefined;
  readonly total: number;
}

export function StepIndicator({ className, current, label, total, ...props }: StepIndicatorProps) {
  const labels = useHelpraLabels();
  const safeTotal = Math.max(1, Math.trunc(total));
  const safeCurrent = Math.min(Math.max(1, Math.trunc(current)), safeTotal);
  const textLabel = typeof label === "string" ? label : labels.stepOf(safeCurrent, safeTotal);

  return (
    <span {...props} className={cx("helpra-steps", className)}>
      <span aria-hidden="true" className="helpra-steps__dots">
        {Array.from({ length: safeTotal }, (_, index) => {
          const stepNumber = index + 1;
          return (
            <i
              className={cx(stepNumber < safeCurrent && "is-done", stepNumber === safeCurrent && "is-on")}
              key={stepNumber}
            />
          );
        })}
      </span>
      {label === false ? (
        <span className="helpra-visually-hidden">{textLabel}</span>
      ) : (
        <span className="helpra-steps__label">{textLabel}</span>
      )}
    </span>
  );
}

export interface EnterHintProps extends HTMLAttributes<HTMLElement> {
  readonly label?: string | undefined;
}

export function EnterHint({ className, label = "Enter", ...props }: EnterHintProps) {
  return (
    <kbd
      {...props}
      aria-label={label}
      className={cx("helpra-enter-hint", className)}
      title={label}
    >
      <svg
        aria-hidden="true"
        fill="none"
        height={12}
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2.2}
        viewBox="0 0 24 24"
        width={12}
      >
        <path d="M20 4v7a4 4 0 0 1-4 4H4" />
        <path d="m9 10-5 5 5 5" />
      </svg>
    </kbd>
  );
}
