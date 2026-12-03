import { useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";
import { useCabinetMotion } from "../utils/cabinet-motion.js";

export function useSegmentedSelection(selection: string, selector = ".helpra-tabs__tab.is-active") {
  const ref = useRef<HTMLDivElement | null>(null);
  useSlidingSelection(ref, selection, selector);
  return ref;
}

export function useSlidingSelection(
  listRef: RefObject<HTMLElement | null>,
  selection: string | null,
  selector: string
): void {
  const motion = useCabinetMotion();
  const previousRef = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const list = listRef.current;
    const item = list?.querySelector<HTMLElement>(selector) ?? null;
    const previous = previousRef.current;
    previousRef.current = item;

    if (
      !motion ||
      list === null ||
      item === null ||
      previous === null ||
      previous === item ||
      !previous.isConnected ||
      !list.contains(previous) ||
      typeof item.animate !== "function"
    ) {
      return;
    }

    if (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const from = previous.getBoundingClientRect();
    const to = item.getBoundingClientRect();
    if (!from.width || !from.height || !to.width || !to.height) return;

    const fill = document.createElement("i");
    fill.setAttribute("aria-hidden", "true");
    fill.className = "helpra-selection-motion";
    item.prepend(fill);

    const dx = from.left - to.left;
    const dy = from.top - to.top;
    const animation = fill.animate(
      [
        { transform: `translate3d(${dx}px, ${dy}px, 0)` },
        { transform: "translate3d(0, 0, 0)" }
      ],
      { duration: 180, easing: "cubic-bezier(0.2, 0, 0, 1)" }
    );
    const cleanup = () => fill.remove();
    void animation.finished.then(cleanup, cleanup);
    return () => {
      animation.cancel();
      fill.remove();
    };
  }, [listRef, motion, selection, selector]);
}
