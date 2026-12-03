import { forwardRef, useRef } from "react";
import type { HTMLAttributes, MouseEventHandler, ReactNode, Ref } from "react";
import { cx } from "../utils/cx.js";
import { useMergedRef } from "../utils/merge-refs.js";
import { useAutoHostSurface } from "../utils/use-auto-host-surface.js";

export type CardElement = "article" | "div" | "section";

export const cardElevations = ["surface", "nested", "flat"] as const;
export type CardElevation = (typeof cardElevations)[number];

export const cardPaddings = ["none", "sm", "md"] as const;
export type CardPadding = (typeof cardPaddings)[number];

export interface CardProps extends HTMLAttributes<HTMLElement> {
  readonly as?: CardElement | undefined;
  readonly elevation?: CardElevation | undefined;
  readonly padding?: CardPadding | undefined;
}

export const Card = forwardRef<HTMLElement, CardProps>(function Card(
  {
    as: Component = "section",
    children,
    className,
    elevation = "surface",
    padding = "md",
    ...props
  },
  forwardedRef
) {
  const cardRef = useRef<HTMLElement | null>(null);
  const setMergedRef = useMergedRef(cardRef, forwardedRef);
  const hasExplicitSurface =
    "data-surface" in props && (props as Record<string, unknown>)["data-surface"] !== undefined;
  const isCompositeHost =
    typeof className === "string" &&
    /\bhelpra-(?:setup__window|setup-card|modal|panel|panel-surface|window|stage|shell)\b/.test(className);
  const hostSurface = useAutoHostSurface(cardRef, {
    enabled: elevation === "surface" && !hasExplicitSurface && !isCompositeHost,
    resetKey: Component
  });

  return (
    <Component
      {...props}
      className={cx("helpra-card", `helpra-card--${elevation}`, `helpra-card--${padding}`, className)}
      data-elevation={elevation}
      data-helpra-host-surface={hostSurface ?? undefined}
      ref={setMergedRef as Ref<HTMLDivElement>}
    >
      {children}
    </Component>
  );
});

export interface CardHeaderProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  readonly actions?: ReactNode | undefined;
  readonly children?: ReactNode | undefined;
  readonly description?: ReactNode | undefined;
  readonly title?: ReactNode | undefined;
}

export function CardHeader({ actions, children, className, description, title, ...props }: CardHeaderProps) {
  return (
    <div {...props} className={cx("helpra-card__header", className)}>
      {title !== undefined || description !== undefined ? (
        <div className="helpra-card__header-titles">
          {title !== undefined && title !== null ? (
            <strong className="helpra-card__header-title">{title}</strong>
          ) : null}
          {description !== undefined && description !== null ? (
            <span className="helpra-card__header-description">{description}</span>
          ) : null}
        </div>
      ) : null}
      {children}
      {actions !== undefined && actions !== null ? (
        <div className="helpra-card__header-actions">{actions}</div>
      ) : null}
    </div>
  );
}

export interface CardListProps extends HTMLAttributes<HTMLUListElement> {
  readonly children: ReactNode;
}

export function CardList({ children, className, ...props }: CardListProps) {
  return (
    <ul {...props} className={cx("helpra-card__list", className)}>
      {children}
    </ul>
  );
}

export interface CardListItemProps extends HTMLAttributes<HTMLLIElement> {
  readonly children: ReactNode;
}

export function CardListItem({ children, className, ...props }: CardListItemProps) {
  return (
    <li {...props} className={cx("helpra-card__list-item", className)}>
      {children}
    </li>
  );
}

export type RowListDivider = "card" | "hairline";

export interface RowListProps extends HTMLAttributes<HTMLDivElement> {
  readonly children: ReactNode;
  readonly divider?: RowListDivider | undefined;
}

export function RowList({ children, className, divider = "card", ...props }: RowListProps) {
  return (
    <div
      {...props}
      className={cx("helpra-row-list", `helpra-row-list--${divider}`, className)}
      data-divider={divider}
    >
      {children}
    </div>
  );
}

export type RowCardElement = "article" | "button" | "div" | "li";

export interface RowCardProps extends Omit<HTMLAttributes<HTMLElement>, "onClick" | "title"> {
  readonly as?: RowCardElement | undefined;
  readonly current?: boolean | undefined;
  readonly description?: ReactNode | undefined;
  readonly leading?: ReactNode | undefined;
  readonly onClick?: MouseEventHandler<HTMLElement> | undefined;
  readonly title: ReactNode;
  readonly trailing?: ReactNode | undefined;
}

export function RowCard({
  as: Component = "div",
  className,
  current = false,
  description,
  leading,
  onClick,
  title,
  trailing,
  ...props
}: RowCardProps) {
  const buttonProps = Component === "button" ? { type: "button" as const } : {};
  return (
    <Component
      {...props}
      {...buttonProps}
      aria-current={current ? "true" : undefined}
      className={cx("helpra-row-card", current && "is-current", onClick !== undefined && "is-interactive", className)}
      onClick={onClick}
    >
      {leading !== undefined ? <span className="helpra-row-card__leading">{leading}</span> : <span aria-hidden="true" />}
      <span className="helpra-row-card__main">
        <strong className="helpra-row-card__title">{title}</strong>
        {description !== undefined && description !== null ? (
          <small className="helpra-row-card__description">{description}</small>
        ) : null}
      </span>
      {trailing !== undefined ? <span className="helpra-row-card__trailing">{trailing}</span> : <span aria-hidden="true" />}
    </Component>
  );
}
