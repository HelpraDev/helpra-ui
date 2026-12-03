import { useRef } from "react";
import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../../primitives/utils/cx.js";
import { useOverflowEdges } from "../../primitives/utils/use-overflow-edges.js";

export interface ScrollAreaProps extends HTMLAttributes<HTMLDivElement> {
  readonly children: ReactNode;
  readonly edges?: "fade" | "dissolve" | "none" | undefined;
  readonly viewportClassName?: string | undefined;
}

export function ScrollArea({
  children,
  className,
  edges = "fade",
  viewportClassName,
  ...props
}: ScrollAreaProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  useOverflowEdges(viewportRef, edges !== "none");

  return (
    <div {...props} className={cx("helpra-scroll-area", className)}>
      <div
        className={cx(
          "helpra-scroll-area__viewport",
          edges !== "none" && "helpra-scroll-edges",
          edges === "dissolve" && "helpra-feed-dissolve",
          viewportClassName
        )}
        ref={viewportRef}
      >
        {children}
      </div>
    </div>
  );
}
