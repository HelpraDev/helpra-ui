import { ChevronRight } from "lucide-react";
import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../utils/cx.js";
import { useHelpraLabels } from "../utils/labels.js";
import { sanitizeSafeHref } from "../utils/safe-href.js";

export interface BreadcrumbItem {
  readonly href?: string | undefined;
  readonly id: string;
  readonly label: ReactNode;
  readonly onClick?: (() => void) | undefined;
}

export interface BreadcrumbsProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  readonly items: readonly BreadcrumbItem[];
  readonly label?: string | undefined;
}

/**
 * Accessible breadcrumb trail (`<nav><ol class="helpra-breadcrumbs">`) with canonical 14px `ChevronRight`
 * separators, sanitized links, and `aria-current="page"` on the trailing item.
 */
export function Breadcrumbs({ className, items, label, ...props }: BreadcrumbsProps) {
  const labels = useHelpraLabels();
  const navLabel = label ?? labels.navigation;

  return (
    <nav {...props} aria-label={navLabel} className={cx("helpra-breadcrumbs-nav", className)}>
      <ol className="helpra-breadcrumbs">
        {items.map((item, index) => {
          const isCurrent = index === items.length - 1;
          const safeHref = isCurrent ? undefined : sanitizeSafeHref(item.href);

          return (
            <li className="helpra-breadcrumbs__item" key={item.id}>
              {index > 0 ? (
                <ChevronRight
                  aria-hidden="true"
                  className="helpra-breadcrumbs__sep"
                  size={14}
                  strokeWidth={1.9}
                />
              ) : null}
              {isCurrent ? (
                <span aria-current="page" className="helpra-breadcrumbs__current">
                  {item.label}
                </span>
              ) : safeHref !== undefined ? (
                <a
                  className="helpra-breadcrumbs__link"
                  href={safeHref}
                  onClick={
                    item.onClick !== undefined
                      ? () => {
                          item.onClick?.();
                        }
                      : undefined
                  }
                >
                  {item.label}
                </a>
              ) : item.onClick !== undefined ? (
                <button className="helpra-breadcrumbs__link" onClick={item.onClick} type="button">
                  {item.label}
                </button>
              ) : (
                <span className="helpra-breadcrumbs__text">{item.label}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
