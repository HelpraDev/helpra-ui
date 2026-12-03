import { useLayoutEffect, useRef } from "react";
import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { cx } from "../utils/cx.js";
import { useHelpraLabels } from "../utils/labels.js";
import { alignSkeletonSweep } from "./skeleton-wave.js";
import type { DeferredSkeletonPhase } from "./use-deferred-skeleton.js";

export { alignSkeletonSweep } from "./skeleton-wave.js";
export { useDeferredSkeleton } from "./use-deferred-skeleton.js";
export type { DeferredSkeletonPhase, UseDeferredSkeletonOptions } from "./use-deferred-skeleton.js";

export type SkeletonShape = "line" | "line-lg" | "line-xl" | "circle" | "icon" | "block" | "card";
export type SkeletonLegacyVariant = "text" | "title" | "block" | "card" | "circle";

export interface SkeletonProps extends HTMLAttributes<HTMLSpanElement> {
  readonly height?: number | string | undefined;
  readonly shape?: SkeletonShape | undefined;
  /** Legacy alias for `shape` supporting existing design-system previews. */
  readonly variant?: SkeletonLegacyVariant | undefined;
  readonly width?: number | string | undefined;
}

const legacyVariantToShape: Record<SkeletonLegacyVariant, SkeletonShape> = {
  block: "block",
  card: "card",
  circle: "circle",
  text: "line",
  title: "line-lg"
};

export function Skeleton({
  className,
  height,
  shape,
  style,
  variant,
  width,
  ...props
}: SkeletonProps) {
  const resolvedShape: SkeletonShape = shape ?? (variant !== undefined ? legacyVariantToShape[variant] : "block");
  const mergedStyle: CSSProperties = {
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
    ...style
  };

  return (
    <span
      {...props}
      aria-hidden="true"
      className={cx(
        "helpra-sk",
        `helpra-sk--${resolvedShape}`,
        variant !== undefined && `helpra-skeleton--${variant}`,
        className
      )}
      style={mergedStyle}
    />
  );
}

export type SkeletonRegionTag = "article" | "aside" | "div" | "section";

export interface SkeletonRegionProps extends Omit<HTMLAttributes<HTMLElement>, "role"> {
  readonly as?: SkeletonRegionTag | undefined;
  readonly children?: ReactNode | undefined;
  readonly label?: string | undefined;
  readonly phase?: Extract<DeferredSkeletonPhase, "pending" | "skeleton"> | undefined;
}

export function SkeletonRegion({
  as: Tag = "div",
  children,
  className,
  label,
  phase = "skeleton",
  ...props
}: SkeletonRegionProps) {
  const regionRef = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    alignSkeletonSweep(regionRef.current);
  });

  return (
    <Tag
      {...props}
      aria-busy="true"
      className={cx("helpra-skeleton", className)}
      data-skeleton-phase={phase}
      ref={(node: HTMLElement | null) => {
        regionRef.current = node;
      }}
    >
      {label === undefined ? null : (
        <span aria-live="polite" className="helpra-skeleton__status" role="status">
          {label}
        </span>
      )}
      {children}
    </Tag>
  );
}

export interface SkeletonGroupProps extends HTMLAttributes<HTMLDivElement> {
  readonly children?: ReactNode | undefined;
  readonly gap?: number | string | undefined;
  readonly label?: string | undefined;
}

/** Compatibility alias wrapping `SkeletonRegion` with a default gap stack. */
export function SkeletonGroup({ children, className, gap = 8, label, style, ...props }: SkeletonGroupProps) {
  const labels = useHelpraLabels();
  return (
    <SkeletonRegion
      {...props}
      className={cx("helpra-skeleton-group", className)}
      label={label ?? labels.loading}
      style={{ display: "grid", gap, ...style }}
    >
      {children}
    </SkeletonRegion>
  );
}
