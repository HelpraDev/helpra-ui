import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { resolveHostSurface } from "./resolve-host-surface.js";
import type { HostSurface } from "./resolve-host-surface.js";

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

const OBSERVED_ATTRS: MutationObserverInit = {
  attributeFilter: ["style", "class", "data-surface", "data-theme"],
  attributes: true
};

export interface UseAutoHostSurfaceOptions {
  readonly enabled?: boolean | undefined;
  readonly resetKey?: boolean | number | string | undefined;
}

/**
 * Post-hydration hook that resolves the nearest non-library painted ancestor's Helpra
 * surface token and observes the entire ancestor chain up to `documentElement` for
 * `style`, `class`, `data-surface`, and `data-theme` updates without `subtree: true`.
 * Automatically re-attaches when a polymorphic component swaps its underlying DOM node
 * (e.g. `Card` switching `as="section"` -> `as="article"`) and disconnects cleanly on unmount.
 */
export function useAutoHostSurface(
  nodeRef: RefObject<HTMLElement | null>,
  options?: UseAutoHostSurfaceOptions | undefined
): HostSurface | null {
  const enabled = options?.enabled ?? true;
  const resetKey = options?.resetKey;
  const [autoSurface, setAutoSurface] = useState<HostSurface | null>(null);

  const observerRef = useRef<MutationObserver | null>(null);
  const observedNodeRef = useRef<HTMLElement | null>(null);
  const lastResetKeyRef = useRef<boolean | number | string | undefined>(resetKey);
  const mountedRef = useRef(false);
  const enabledRef = useRef(false);

  const disconnect = useCallback((): void => {
    if (observerRef.current !== null) {
      observerRef.current.disconnect();
      observerRef.current = null;
    }
    observedNodeRef.current = null;
  }, []);

  const attachToNode = useCallback(
    (node: HTMLElement | null): void => {
      if (!enabledRef.current || node === null) {
        disconnect();
        if (!enabledRef.current) {
          setAutoSurface((prev) => (prev === null ? prev : null));
        }
        return;
      }

      disconnect();
      observedNodeRef.current = node;

      const syncSurface = (): void => {
        if (!mountedRef.current || !enabledRef.current) {
          disconnect();
          return;
        }
        const liveNode = nodeRef.current;
        if (liveNode === null) {
          disconnect();
          return;
        }
        if (liveNode !== observedNodeRef.current) {
          attachToNode(liveNode);
          return;
        }
        const next = resolveHostSurface(liveNode);
        setAutoSurface((prev) => (prev === next ? prev : next));
      };

      const initial = resolveHostSurface(node);
      setAutoSurface((prev) => (prev === initial ? prev : initial));

      if (typeof MutationObserver !== "function") {
        return;
      }

      const observer = new MutationObserver(syncSurface);
      const rootEl = node.ownerDocument?.documentElement ?? null;
      let observedRoot = false;
      let ancestor: HTMLElement | null = node.parentElement;

      while (ancestor) {
        if (ancestor === rootEl) {
          observedRoot = true;
        }
        observer.observe(ancestor, OBSERVED_ATTRS);
        ancestor = ancestor.parentElement;
      }

      if (rootEl && !observedRoot) {
        observer.observe(rootEl, OBSERVED_ATTRS);
      }

      observerRef.current = observer;
    },
    [disconnect, nodeRef]
  );

  // Post-hydration attach & live DOM-node swap detection (commit-only ref updates, no-op on ordinary re-renders)
  useIsomorphicLayoutEffect(() => {
    mountedRef.current = true;
    enabledRef.current = enabled;
    const resetChanged = lastResetKeyRef.current !== resetKey;
    lastResetKeyRef.current = resetKey;

    if (!enabled) {
      disconnect();
      setAutoSurface((prev) => (prev === null ? prev : null));
      return;
    }

    const liveNode = nodeRef.current;
    if (liveNode === null) {
      disconnect();
      return;
    }

    const hasObserverSupport = typeof MutationObserver === "function";
    if (resetChanged || liveNode !== observedNodeRef.current || (hasObserverSupport && observerRef.current === null)) {
      attachToNode(liveNode);
    }
  });

  // Guaranteed observer teardown on component unmount (and React StrictMode remount cycles)
  useIsomorphicLayoutEffect(() => {
    return () => {
      mountedRef.current = false;
      enabledRef.current = false;
      disconnect();
    };
  }, [disconnect]);

  return enabled ? autoSurface : null;
}
