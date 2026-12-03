import { ChevronDown, FileDiff } from "lucide-react";
import { useState } from "react";
import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../../primitives/utils/cx.js";
import { useHelpraLabels } from "../../primitives/utils/labels.js";

export type DiffLineKind = "context" | "heading" | "removed" | "added" | "note";

export interface DiffLineProps extends HTMLAttributes<HTMLDivElement> {
  readonly children: ReactNode;
  readonly kind?: DiffLineKind | undefined;
}

export function DiffLine({ children, className, kind = "context", ...props }: DiffLineProps) {
  return (
    <div {...props} className={cx("helpra-diff-line", `is-${kind}`, className)} data-kind={kind}>
      <span>{children}</span>
    </div>
  );
}

export interface DiffCardProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  readonly actions?: ReactNode | undefined;
  readonly children: ReactNode;
  readonly defaultExpanded?: boolean | undefined;
  readonly expandedContent?: ReactNode | undefined;
  readonly expandLabel?: string | undefined;
  readonly collapseLabel?: string | undefined;
  readonly icon?: ReactNode | undefined;
  readonly meta?: ReactNode | undefined;
  readonly title: ReactNode;
}

/**
 * Matte ceramic / graphite diff card with zero borders, full-bleed pastel stripes
 * (`--diff-del-bg` / `--diff-add-bg`), optional expandable footer, and action row.
 */
export function DiffCard({
  actions,
  children,
  className,
  collapseLabel,
  defaultExpanded = false,
  expandedContent,
  expandLabel,
  icon,
  meta,
  title,
  ...props
}: DiffCardProps) {
  const labels = useHelpraLabels();
  const [expanded, setExpanded] = useState(defaultExpanded);

  return (
    <section {...props} className={cx("helpra-diff-block", className)}>
      <div className="helpra-diff-card">
        <header className="helpra-diff-card__head">
          <span aria-hidden="true" className="helpra-diff-card__icon">
            {icon ?? <FileDiff size={15} strokeWidth={1.9} />}
          </span>
          <strong className="helpra-diff-card__title">{title}</strong>
          {meta !== undefined && meta !== null ? <small className="helpra-diff-card__meta">{meta}</small> : null}
        </header>
        <div className="helpra-diff-card__body">{children}</div>
        {expandedContent !== undefined && expandedContent !== null ? (
          <>
            {expanded ? <div className="helpra-diff-card__expanded">{expandedContent}</div> : null}
            <button
              aria-expanded={expanded}
              className={cx("helpra-diff-card__foot", expanded && "is-expanded")}
              onClick={() => setExpanded((current) => !current)}
              type="button"
            >
              <ChevronDown aria-hidden="true" className="helpra-diff-card__chevron" size={14} strokeWidth={2} />
              <span>{expanded ? (collapseLabel ?? labels.collapse) : (expandLabel ?? labels.expand)}</span>
            </button>
          </>
        ) : null}
      </div>
      {actions !== undefined && actions !== null ? <div className="helpra-diff-actions">{actions}</div> : null}
    </section>
  );
}
