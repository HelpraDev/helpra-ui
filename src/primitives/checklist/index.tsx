import { Check } from "lucide-react";
import type { HTMLAttributes, ReactNode } from "react";
import { Badge } from "../badge/index.js";
import type { BadgeTone } from "../badge/index.js";
import { cx } from "../utils/cx.js";

export interface ChecklistStepItem {
  readonly action?: ReactNode | undefined;
  readonly completed?: boolean | undefined;
  readonly description?: ReactNode | undefined;
  readonly id: string;
  readonly statusLabel?: ReactNode | undefined;
  readonly statusTone?: BadgeTone | undefined;
  readonly title: ReactNode;
}

export interface StepListProps extends HTMLAttributes<HTMLOListElement> {
  readonly steps: readonly ChecklistStepItem[];
}

export function StepList({ className, steps, ...props }: StepListProps) {
  return (
    <ol {...props} className={cx("helpra-step-list", className)}>
      {steps.map((step, index) => (
        <li className={cx("helpra-step-list__item", step.completed && "is-completed")} key={step.id}>
          <span aria-hidden="true" className="helpra-step-list__mark">
            {step.completed ? <Check size={14} strokeWidth={2.2} /> : index + 1}
          </span>
          <div className="helpra-step-list__main">
            <strong className="helpra-step-list__title">{step.title}</strong>
            {step.description !== undefined && step.description !== null ? (
              <p className="helpra-step-list__description">{step.description}</p>
            ) : null}
          </div>
          <div className="helpra-step-list__aside">
            {step.statusLabel !== undefined && step.statusLabel !== null ? (
              <Badge tone={step.statusTone ?? (step.completed ? "success" : "neutral")}>
                {step.statusLabel}
              </Badge>
            ) : null}
            {step.action}
          </div>
        </li>
      ))}
    </ol>
  );
}

export interface ChecklistCardProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  readonly aside?: ReactNode | undefined;
  readonly description?: ReactNode | undefined;
  readonly progressLabel?: string | undefined;
  readonly steps: readonly ChecklistStepItem[];
  readonly title: ReactNode;
}

export function ChecklistCard({
  aside,
  className,
  description,
  progressLabel,
  steps,
  title,
  ...props
}: ChecklistCardProps) {
  const total = steps.length;
  const completed = steps.filter((step) => step.completed).length;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
  const computedProgressLabel = progressLabel ?? `${completed} / ${total}`;

  return (
    <section {...props} className={cx("helpra-card", "helpra-checklist-card", className)}>
      <header className="helpra-checklist-card__header">
        <div className="helpra-checklist-card__head-row">
          <div className="helpra-checklist-card__titles">
            <h3 className="helpra-checklist-card__title">{title}</h3>
            {description !== undefined && description !== null ? (
              <p className="helpra-checklist-card__description">{description}</p>
            ) : null}
          </div>
          {aside !== undefined && aside !== null ? (
            <div className="helpra-checklist-card__aside">{aside}</div>
          ) : null}
        </div>
        <div className="helpra-checklist-card__progress-wrap">
          <div
            aria-label={computedProgressLabel}
            aria-valuemax={total}
            aria-valuemin={0}
            aria-valuenow={completed}
            className="helpra-checklist-card__progress"
            role="progressbar"
          >
            <span className="helpra-checklist-card__progress-fill" style={{ width: `${percent}%` }} />
          </div>
          <span className="helpra-checklist-card__progress-label">{computedProgressLabel}</span>
        </div>
      </header>
      <StepList steps={steps} />
    </section>
  );
}
