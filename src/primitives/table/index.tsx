import type { HTMLAttributes, ReactNode, TableHTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from "react";
import { cx } from "../utils/cx.js";

export type TableResponsiveMode = "scroll" | "stack";
export type TableTextAlign = "start" | "center" | "end";

export const tableVariants = ["card", "embedded", "edge"] as const;
export type TableVariant = (typeof tableVariants)[number];

export interface TableProps extends TableHTMLAttributes<HTMLTableElement> {
  readonly caption?: ReactNode | undefined;
  readonly dense?: boolean | undefined;
  readonly responsive?: TableResponsiveMode | undefined;
  readonly variant?: TableVariant | undefined;
  readonly wrapperClassName?: string | undefined;
}

export function Table({
  caption,
  children,
  className,
  dense = false,
  responsive = "scroll",
  variant,
  wrapperClassName,
  ...props
}: TableProps) {
  const isAutoVariant = variant === undefined;
  const resolvedVariant: TableVariant = variant ?? "card";

  return (
    <div
      className={cx(
        "helpra-table-wrap",
        `helpra-table-wrap--${resolvedVariant}`,
        !isAutoVariant && "helpra-table-wrap--explicit",
        `helpra-table-wrap--${responsive}`,
        wrapperClassName
      )}
      data-variant={resolvedVariant}
      data-variant-auto={isAutoVariant ? "true" : undefined}
    >
      <table {...props} className={cx("helpra-table", dense && "helpra-table--dense", className)}>
        {caption !== undefined && caption !== null ? (
          <caption className="helpra-table__caption">{caption}</caption>
        ) : null}
        {children}
      </table>
    </div>
  );
}

export function TableHeader({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead {...props} className={cx("helpra-table__header", className)} />;
}

export function TableBody({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody {...props} className={cx("helpra-table__body", className)} />;
}

export function TableRow({ className, ...props }: HTMLAttributes<HTMLTableRowElement>) {
  return <tr {...props} className={cx("helpra-table__row", className)} />;
}

export interface TableHeadProps extends ThHTMLAttributes<HTMLTableCellElement> {
  readonly textAlign?: TableTextAlign | undefined;
}

export function TableHead({ className, scope = "col", textAlign = "start", ...props }: TableHeadProps) {
  return (
    <th
      {...props}
      className={cx("helpra-table__head", `helpra-table__align--${textAlign}`, className)}
      scope={scope}
    />
  );
}

export interface TableCellProps extends TdHTMLAttributes<HTMLTableCellElement> {
  readonly mobileLabel?: string | undefined;
  readonly textAlign?: TableTextAlign | undefined;
}

export function TableCell({ className, mobileLabel, textAlign = "start", ...props }: TableCellProps) {
  return (
    <td
      {...props}
      className={cx("helpra-table__cell", `helpra-table__align--${textAlign}`, className)}
      data-mobile-label={mobileLabel}
    />
  );
}
