import { useCallback } from "react";
import type { MutableRefObject, Ref, RefCallback } from "react";

/**
 * Merges a local mutable ref with an optional forwarded React ref while preserving
 * React 19 callback ref cleanup functions (`attach -> cleanup`) and React 18 /
 * ordinary callback ref null-detach semantics (`attach -> null`).
 */
export function useMergedRef<T>(
  localRef: MutableRefObject<T | null>,
  forwardedRef?: Ref<T> | undefined
): RefCallback<T> {
  return useCallback(
    (node: T | null) => {
      localRef.current = node;
      if (typeof forwardedRef === "function") {
        const cleanup: unknown = forwardedRef(node);
        if (typeof cleanup === "function") {
          return () => {
            localRef.current = null;
            (cleanup as () => void)();
          };
        }
        return undefined;
      }
      if (forwardedRef !== null && forwardedRef !== undefined) {
        (forwardedRef as MutableRefObject<T | null>).current = node;
      }
      return undefined;
    },
    [forwardedRef, localRef]
  );
}
