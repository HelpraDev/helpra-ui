import { useEffect, type RefObject } from "react";

export const overflowEdgeThreshold = 4;

export function useOverflowEdges(areaRef: RefObject<HTMLElement | null>, enabled = true, elementKey?: string): void {
  useEffect(() => {
    const area = areaRef.current;
    if (area === null || !enabled) {
      return undefined;
    }

    const update = () => {
      const range = area.scrollHeight - area.clientHeight;
      const scrolls = range > overflowEdgeThreshold;
      area.toggleAttribute("data-overflow-start", scrolls && area.scrollTop > overflowEdgeThreshold);
      area.toggleAttribute("data-overflow-end", scrolls && area.scrollTop < range - overflowEdgeThreshold);
    };

    const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    const watchContent = () => {
      if (resizeObserver === null) return;
      resizeObserver.disconnect();
      resizeObserver.observe(area);
      for (const child of Array.from(area.children)) {
        resizeObserver.observe(child);
      }
    };

    let frame = 0;
    let childrenChanged = false;
    const mutationObserver =
      typeof MutationObserver !== "undefined"
        ? new MutationObserver((records) => {
            childrenChanged ||= records.some((record) => record.target === area);
            window.cancelAnimationFrame(frame);
            frame = window.requestAnimationFrame(() => {
              if (childrenChanged) {
                childrenChanged = false;
                watchContent();
              }
              update();
            });
          })
        : null;

    area.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    mutationObserver?.observe(area, { childList: true, subtree: true });
    watchContent();
    update();

    return () => {
      window.cancelAnimationFrame(frame);
      mutationObserver?.disconnect();
      resizeObserver?.disconnect();
      area.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      area.removeAttribute("data-overflow-start");
      area.removeAttribute("data-overflow-end");
    };
  }, [areaRef, elementKey, enabled]);
}
