import { observeOverlayAppearance, showOverlayPopover, viewportOverlayHost } from "./overlay-portal.js";

export interface HelpraTooltipOptions {
  readonly delay?: number | undefined;
  readonly elevation?: "overlay" | "tight" | undefined;
  readonly passive?: boolean | undefined;
  readonly surface?: "inverted" | "float" | undefined;
}

export interface TooltipBounds {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

const viewportMargin = 8;
const gap = 6;
const leaveDelay = 150;
let nextTooltipId = 0;

export function createTooltipLayer(doc: Document, options: HelpraTooltipOptions) {
  const tip = doc.createElement("div");
  tip.id = `helpra-tooltip-${++nextTooltipId}`;
  tip.className = "helpra-tooltip";
  tip.setAttribute("role", "tooltip");
  tip.dataset["elevation"] = options.elevation ?? "overlay";
  tip.dataset["surface"] = options.surface ?? "inverted";
  let removeAppearance: (() => void) | undefined;
  let hidePopover: (() => void) | undefined;
  let leaveTimer: number | undefined;

  function cancelLeave(): void {
    if (leaveTimer !== undefined) doc.defaultView?.clearTimeout(leaveTimer);
    leaveTimer = undefined;
  }

  function hide(): void {
    cancelLeave();
    removeAppearance?.();
    hidePopover?.();
    tip.remove();
    removeAppearance = undefined;
    hidePopover = undefined;
  }

  function show(source: Element, label: string, bounds: TooltipBounds, passive: boolean): boolean {
    hide();
    const view = doc.defaultView;
    if (!view || !source.isConnected) return false;
    const { left, top, width, height } = bounds;
    const right = left + width;
    const bottom = top + height;
    if (bottom <= 0 || top >= view.innerHeight || right <= 0 || left >= view.innerWidth) return false;
    const centerX = (Math.max(left, 0) + Math.min(right, view.innerWidth)) / 2;
    tip.textContent = label;
    tip.toggleAttribute("data-passive", passive || options.passive !== false);
    viewportOverlayHost(doc, source).appendChild(tip);
    removeAppearance = observeOverlayAppearance(source, tip);
    hidePopover = showOverlayPopover(tip);
    const rect = tip.getBoundingClientRect();
    const desiredX = centerX - rect.width / 2;
    const above = top - rect.height - gap;
    const desiredY = above >= viewportMargin ? above : bottom + gap;
    tip.style.left = `${Math.round(Math.max(viewportMargin, Math.min(desiredX, view.innerWidth - rect.width - viewportMargin)))}px`;
    tip.style.top = `${Math.round(Math.max(viewportMargin, Math.min(desiredY, view.innerHeight - rect.height - viewportMargin)))}px`;
    return true;
  }

  function contains(node: Node): boolean {
    return tip.contains(node);
  }

  function leave(dismiss: () => void): void {
    cancelLeave();
    const view = doc.defaultView;
    if (!view || !tip.isConnected || tip.hasAttribute("data-passive")) dismiss();
    else if (!tip.matches(":hover")) leaveTimer = view.setTimeout(dismiss, leaveDelay);
  }

  return { id: tip.id, hide, show, contains, cancelLeave, leave };
}
