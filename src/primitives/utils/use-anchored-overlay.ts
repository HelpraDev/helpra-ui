import { useLayoutEffect } from "react";
import type { RefObject } from "react";
import {
  observeOverlayAppearance,
  resolveModalOwnerFromElement,
  showOverlayPopover,
  viewportOverlayHost
} from "./overlay-portal.js";

interface AnchoredOverlayOptions {
  readonly anchorRef: RefObject<HTMLElement | null>;
  readonly popupRef: RefObject<HTMLElement | null>;
  readonly open: boolean;
  readonly align: "start" | "end";
  readonly gap?: number | undefined;
  readonly matchAnchorWidth?: boolean | undefined;
  readonly maxHeight?: number | undefined;
  readonly placement?: "vertical" | "submenu" | undefined;
  readonly preferredSide?: "above" | "below" | undefined;
  readonly portalContainer?: HTMLElement | null | undefined;
}

const viewportGap = 8;

function createsOverlayBoundary(style: CSSStyleDeclaration): boolean {
  const visualEffects = [style.transform, style.translate, style.rotate, style.scale, style.perspective,
    style.filter, style.backdropFilter, style.clipPath, style.maskImage];
  if (visualEffects.some((value) => value && value !== "none")) return true;
  if (/(?:layout|paint|strict|content)/.test(style.contain) || style.contentVisibility === "auto") return true;
  if (/(?:transform|translate|rotate|scale|perspective|filter|opacity|clip-path|mask)/.test(style.willChange)) return true;

  return (style.zIndex !== "auto" && style.zIndex !== "") || style.position === "fixed" ||
    style.position === "sticky" || style.isolation === "isolate" || Number.parseFloat(style.opacity) < 1;
}

function canHostViewportOverlay(container: HTMLElement, doc: Document): boolean {
  if (!container.isConnected || container.ownerDocument !== doc) return false;
  if (container.closest(".helpra-modal-backdrop, .helpra-modal")) return false;

  const viewport = doc.defaultView;
  if (viewport === null) return false;

  // Escape containing blocks and stacking contexts that can clip or obscure the popup.
  for (let element: HTMLElement | null = container; element !== null && element !== doc.body; element = element.parentElement) {
    if (createsOverlayBoundary(viewport.getComputedStyle(element))) return false;
  }
  return true;
}

function placeOverlay(
  anchor: HTMLElement,
  popup: HTMLElement,
  viewport: Window,
  align: AnchoredOverlayOptions["align"],
  gap: number,
  preferredSide: NonNullable<AnchoredOverlayOptions["preferredSide"]>,
  matchAnchorWidth: boolean,
  maxHeight: number,
  placement: NonNullable<AnchoredOverlayOptions["placement"]>
): void {
  const rect = anchor.getBoundingClientRect();
  const { clientWidth, clientHeight } = anchor.ownerDocument.documentElement;
  const viewportWidth = clientWidth || viewport.innerWidth;
  const viewportHeight = clientHeight || viewport.innerHeight;
  if (matchAnchorWidth) {
    popup.style.width = `${Math.min(rect.width, viewportWidth - 2 * viewportGap)}px`;
  }
  const size = popup.getBoundingClientRect();
  const borderHeight = popup.offsetHeight - popup.clientHeight;
  const height = Math.min(maxHeight, Math.max(size.height, popup.scrollHeight + borderHeight));
  if (placement === "submenu") {
    const right = rect.right + gap;
    const left = right + size.width <= viewportWidth - viewportGap ? right : rect.left - gap - size.width;
    popup.style.left = `${Math.max(viewportGap, Math.min(left, viewportWidth - size.width - viewportGap))}px`;
    popup.style.top = `${Math.max(viewportGap, Math.min(rect.top, viewportHeight - height - viewportGap))}px`;
    popup.style.maxHeight = `${Math.min(maxHeight, viewportHeight - 2 * viewportGap)}px`;
    return;
  }
  const available = {
    above: Math.max(0, rect.top - gap - viewportGap),
    below: Math.max(0, viewportHeight - viewportGap - rect.bottom - gap)
  };
  const oppositeSide = preferredSide === "above" ? "below" : "above";
  const side = height > available[preferredSide] && available[oppositeSide] > available[preferredSide]
    ? oppositeSide
    : preferredSide;
  const visibleHeight = Math.min(height, available[side]);
  const top = side === "above" ? rect.top - gap - visibleHeight : rect.bottom + gap;
  const left = align === "start" ? rect.left : rect.right - size.width;

  popup.style.left = `${Math.max(viewportGap, Math.min(left, viewportWidth - size.width - viewportGap))}px`;
  popup.style.top = `${Math.max(viewportGap, Math.min(top, viewportHeight - visibleHeight - viewportGap))}px`;
  popup.style.maxHeight = `${Math.min(maxHeight, available[side])}px`;
}

export function useAnchoredOverlay({
  anchorRef,
  popupRef,
  open,
  align,
  gap = 4,
  matchAnchorWidth = false,
  maxHeight = Infinity,
  placement = "vertical",
  preferredSide = "below",
  portalContainer
}: AnchoredOverlayOptions): { readonly container: HTMLElement | null; readonly modalOwner: string | undefined } {
  const anchor = open ? anchorRef.current : null;
  const doc = anchor?.ownerDocument;
  const host = doc ? viewportOverlayHost(doc, anchor) : null;
  const container = doc && host === doc.body && portalContainer && canHostViewportOverlay(portalContainer, doc)
    ? portalContainer
    : host;
  const modalOwner = resolveModalOwnerFromElement(anchor) ?? undefined;

  useLayoutEffect(() => {
    const popup = popupRef.current;
    const viewport = anchor?.ownerDocument.defaultView;
    if (!anchor || !popup || !viewport) return;

    // The trigger can have its own fill over the surrounding surface.
    const stopObservingAppearance = observeOverlayAppearance(anchor, popup, anchor.parentElement);
    const hidePopover = showOverlayPopover(popup);
    const place = () => placeOverlay(anchor, popup, viewport, align, gap, preferredSide, matchAnchorWidth, maxHeight, placement);
    place();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    observer?.observe(anchor);
    observer?.observe(popup);
    viewport.addEventListener("scroll", place, true);
    viewport.addEventListener("resize", place);
    return () => {
      stopObservingAppearance();
      hidePopover();
      observer?.disconnect();
      viewport.removeEventListener("scroll", place, true);
      viewport.removeEventListener("resize", place);
    };
  }, [align, anchor, container, gap, popupRef, preferredSide, matchAnchorWidth, maxHeight, placement]);

  return { container, modalOwner };
}
