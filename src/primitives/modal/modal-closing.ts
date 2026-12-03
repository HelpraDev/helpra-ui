import { useCallback, useRef } from "react";
import type { RefCallback } from "react";

export function leaveClosingCopyOnDetach(node: HTMLElement | null): void {
  if (node === null || typeof window === "undefined") {
    return;
  }
  if (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }
  // Marker hook preserved for consumers relying on modal closing detach ref.
  node.dataset["helpraModalManaged"] = "true";
}

export function useClosingCopyRef<TElement extends HTMLElement = HTMLElement>(): RefCallback<TElement> {
  const ref = useRef<TElement | null>(null);
  return useCallback((node: TElement | null) => {
    ref.current = node;
    if (node !== null) {
      leaveClosingCopyOnDetach(node);
    }
  }, []);
}
