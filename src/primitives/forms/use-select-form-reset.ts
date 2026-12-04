import { useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";
import type { SelectControl } from "./select.js";

export function useSelectFormReset(
  control: RefObject<SelectControl | null>,
  onReset: () => void
): void {
  const latest = useRef(onReset);
  useLayoutEffect(() => {
    latest.current = onReset;
  });
  useLayoutEffect(() => {
    const element = control.current;
    const view = element?.ownerDocument.defaultView;
    if (!element || !view) return;
    const root = element.getRootNode();

    const pending = new Set<number>();
    const reset = (event: Event) => {
      if (event.target !== control.current?.form) return;
      // A browser reset can checkpoint microtasks between listeners, before React's onReset.
      const timer = view.setTimeout(() => {
        pending.delete(timer);
        if (!event.defaultPrevented) latest.current();
      }, 0);
      pending.add(timer);
    };
    root.addEventListener("reset", reset, true);
    return () => {
      root.removeEventListener("reset", reset, true);
      for (const timer of pending) view.clearTimeout(timer);
    };
  }, [control]);
}
