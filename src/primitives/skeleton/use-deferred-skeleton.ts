import { useEffect, useRef, useState } from "react";

export type DeferredSkeletonPhase = "idle" | "pending" | "skeleton" | "content";

export interface UseDeferredSkeletonOptions {
  readonly delayMs?: number | undefined;
  readonly minVisibleMs?: number | undefined;
}

const defaultDelayMs = 300;
const defaultMinVisibleMs = 400;

export function useDeferredSkeleton(
  loading: boolean,
  options: UseDeferredSkeletonOptions = {}
): DeferredSkeletonPhase {
  const delayMs = options.delayMs ?? defaultDelayMs;
  const minVisibleMs = options.minVisibleMs ?? defaultMinVisibleMs;
  const [phase, setPhase] = useState<DeferredSkeletonPhase>(loading ? "pending" : "content");
  const shownAtRef = useRef<number | null>(null);

  useEffect(() => {
    if (loading) {
      if (phase === "skeleton") return undefined;
      setPhase("pending");
      const timer = window.setTimeout(() => {
        shownAtRef.current = Date.now();
        setPhase("skeleton");
      }, delayMs);
      return () => window.clearTimeout(timer);
    }

    if (phase === "skeleton" && shownAtRef.current !== null) {
      const elapsed = Date.now() - shownAtRef.current;
      const remaining = Math.max(0, minVisibleMs - elapsed);
      if (remaining > 0) {
        const timer = window.setTimeout(() => {
          shownAtRef.current = null;
          setPhase("content");
        }, remaining);
        return () => window.clearTimeout(timer);
      }
    }

    shownAtRef.current = null;
    setPhase("content");
    return undefined;
  }, [delayMs, loading, minVisibleMs, phase]);

  return phase;
}
