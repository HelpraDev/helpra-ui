import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../utils/cx.js";

export interface MetricItem {
  readonly detail?: ReactNode | undefined;
  readonly label: ReactNode;
  readonly value: ReactNode;
}

export interface MetricGridProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  readonly aside?: ReactNode | undefined;
  readonly description?: ReactNode | undefined;
  readonly metrics: readonly MetricItem[];
  readonly title: ReactNode;
}

export function MetricGrid({ aside, className, description, metrics, title, ...props }: MetricGridProps) {
  return (
    <section {...props} className={cx("helpra-panel", className)}>
      <div className="helpra-section-heading">
        <div>
          <h2 className="helpra-section-heading__title">{title}</h2>
          {description !== undefined && description !== null ? (
            <p className="helpra-section-heading__description">{description}</p>
          ) : null}
        </div>
        {aside !== undefined && aside !== null ? <div>{aside}</div> : null}
      </div>
      <dl className="helpra-metric-grid">
        {metrics.map((metric, index) => (
          <div className="helpra-metric" key={typeof metric.label === "string" ? metric.label : index}>
            <dt className="helpra-metric__label">{metric.label}</dt>
            <dd className="helpra-metric__value">{metric.value}</dd>
            {metric.detail !== undefined && metric.detail !== null ? (
              <dd className="helpra-metric__detail">{metric.detail}</dd>
            ) : null}
          </div>
        ))}
      </dl>
    </section>
  );
}
