import { hasCardInBackdrop } from "./resolve-host-surface.js";

export function viewportOverlayHost(doc: Document, source: Element | null): HTMLElement {
  // A modal dialog makes the rest of the document inert, including body portals.
  return source?.closest<HTMLElement>("dialog[open]") ?? doc.body;
}

export function showOverlayPopover(element: HTMLElement): () => void {
  if (typeof element.showPopover !== "function") return () => {};
  element.setAttribute("popover", "manual");
  element.showPopover();
  return () => {
    if (element.matches(":popover-open")) element.hidePopover();
    element.removeAttribute("popover");
  };
}

export function resolveModalOwnerFromElement(element: Element | null): string | null {
  const boundary = element?.closest("[data-modal-id], [data-modal-portal]");
  if (!boundary) return null;

  const owner = boundary.getAttribute("data-modal-owner") || boundary.getAttribute("data-modal-id");
  if (owner) return owner;

  const legacyPortalId = boundary.getAttribute("data-modal-portal");
  if (legacyPortalId && legacyPortalId !== "true") return legacyPortalId;

  const dialogs = boundary.ownerDocument.querySelectorAll('[role="dialog"][aria-modal="true"][data-modal-id]');
  return dialogs[dialogs.length - 1]?.getAttribute("data-modal-id") ?? null;
}

export function observeOverlayAppearance(
  source: Element | null,
  overlay: HTMLElement,
  backdrop: Element | null = source ?? overlay.ownerDocument.body
): () => void {
  const themeSource = source ?? overlay.ownerDocument.body;
  const update = () => {
    const theme = themeSource.closest("[data-theme]")?.getAttribute("data-theme") ?? "light";
    overlay.setAttribute("data-theme", theme);
    const onCardIn = theme === "light" && hasCardInBackdrop(backdrop);
    overlay.toggleAttribute("data-helpra-menu-on-card-in", onCardIn);
  };
  update();

  // Both the theme and the backdrop can change while the overlay is open.
  const observer = new MutationObserver(update);
  for (let ancestor: Element | null = themeSource; ancestor !== null; ancestor = ancestor.parentElement) {
    observer.observe(ancestor, {
      attributes: true,
      attributeFilter: ["data-theme", "class", "style", "data-helpra-host-surface", "data-surface"]
    });
  }
  return () => observer.disconnect();
}
