export function alignSkeletonSweep(region: HTMLElement | null): void {
  if (region === null || typeof region.getAnimations !== "function") return;
  for (const animation of region.getAnimations({ subtree: true })) {
    if ("animationName" in animation && animation.animationName === "helpra-sk-sweep" && animation.startTime !== 0) {
      animation.startTime = 0;
    }
  }
}
