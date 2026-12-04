import { ChevronRight } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { HTMLAttributes, MouseEvent, ReactNode, ToggleEvent, TransitionEvent } from "react";
import { cx } from "../utils/cx.js";

const closedContentLifetimeMs = 400;

export interface DisclosureProps extends HTMLAttributes<HTMLDivElement> {
  readonly children: ReactNode;
  readonly foldsAway?: boolean | undefined;
  readonly lazy?: boolean | undefined;
  readonly open: boolean;
}

export function Disclosure({
  children,
  className,
  foldsAway = false,
  lazy: lazyContent = false,
  onTransitionEnd,
  open,
  ...props
}: DisclosureProps) {
  const lazy = lazyContent || foldsAway;
  const [rendersContent, setRendersContent] = useState(open || !lazy);
  if (open && !rendersContent) {
    setRendersContent(true);
  }

  useEffect(() => {
    if (open || !lazy || !rendersContent) {
      return;
    }

    const timer = window.setTimeout(() => setRendersContent(false), closedContentLifetimeMs);
    return () => window.clearTimeout(timer);
  }, [lazy, open, rendersContent]);

  function dropFoldedContent(event: TransitionEvent<HTMLDivElement>): void {
    onTransitionEnd?.(event);
    if (lazy && !open && event.target === event.currentTarget && event.propertyName === "grid-template-rows") {
      setRendersContent(false);
    }
  }

  return (
    <div
      {...props}
      className={cx("helpra-disclosure", open && "is-open", className)}
      data-folds-away={foldsAway ? "" : undefined}
      hidden={foldsAway && !rendersContent ? true : undefined}
      onTransitionEnd={dropFoldedContent}
    >
      <div className="helpra-disclosure__body">{rendersContent ? children : null}</div>
    </div>
  );
}

type DetailsPhase = "closed" | "opening" | "open" | "closing";

export interface DetailsProps extends HTMLAttributes<HTMLDetailsElement> {
  readonly bodyClassName?: string | undefined;
  readonly children: ReactNode;
  readonly defaultOpen?: boolean | undefined;
  readonly forceOpen?: boolean | undefined;
  readonly onOpenChange?: ((open: boolean) => void) | undefined;
  readonly summary: ReactNode;
  readonly summaryClassName?: string | undefined;
  readonly summaryLabel?: string | undefined;
}

export function Details({
  bodyClassName,
  children,
  className,
  defaultOpen = false,
  forceOpen = false,
  onOpenChange,
  onToggle,
  summary,
  summaryClassName,
  summaryLabel,
  ...props
}: DetailsProps) {
  const [phase, setPhase] = useState<DetailsPhase>(defaultOpen || forceOpen ? "open" : "closed");
  const detailsRef = useRef<HTMLDetailsElement | null>(null);

  useLayoutEffect(() => {
    if (phase !== "opening") return;
    detailsRef.current?.getBoundingClientRect();
    setPhase("open");
  }, [phase]);

  useEffect(() => {
    if (forceOpen) {
      setPhase((current) => (current === "closed" || current === "closing" ? "opening" : current));
    }
  }, [forceOpen]);

  useEffect(() => {
    if (phase !== "closing") return;
    const timer = window.setTimeout(() => setPhase("closed"), closedContentLifetimeMs);
    return () => window.clearTimeout(timer);
  }, [phase]);

  function toggle(event: MouseEvent<HTMLElement>): void {
    if (event.defaultPrevented) return;
    event.preventDefault();
    const isExpanded = phase === "open" || phase === "opening";
    const nextOpen = !isExpanded;
    onOpenChange?.(nextOpen);
    setPhase(nextOpen ? "opening" : "closing");
  }

  function handleTransitionEnd(event: TransitionEvent<HTMLDivElement>): void {
    if (phase === "closing" && event.target === event.currentTarget && event.propertyName === "grid-template-rows") {
      setPhase("closed");
    }
  }

  function handleToggle(event: ToggleEvent<HTMLDetailsElement>): void {
    onToggle?.(event);
  }

  const isExpanded = phase === "open" || phase === "opening";
  const isDomOpen = phase !== "closed";

  return (
    <details
      {...props}
      className={cx("helpra-details", isExpanded && "is-expanded", className)}
      onToggle={handleToggle}
      open={isDomOpen}
      ref={detailsRef}
    >
      <summary
        aria-label={summaryLabel}
        className={cx("helpra-details__summary", summaryClassName)}
        onClick={toggle}
      >
        <ChevronRight aria-hidden="true" className="helpra-details__chevron" size={14} />
        {summary}
      </summary>
      <div
        className={cx("helpra-disclosure", phase === "open" && "is-open")}
        onTransitionEnd={handleTransitionEnd}
      >
        <div className={cx("helpra-disclosure__body", bodyClassName)}>{children}</div>
      </div>
    </details>
  );
}
