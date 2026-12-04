import { createTooltipLayer } from "./tooltip-layer.js";
import type { HelpraTooltipOptions } from "./tooltip-layer.js";

export type { HelpraTooltipOptions };

const previewFrames = new WeakMap<Element, number>();
const previewRegistration = "helpra:tooltip-preview-registered";

export function registerTooltipPreviewFrame(frame: HTMLIFrameElement): () => void {
  const registrations = previewFrames.get(frame) ?? 0;
  previewFrames.set(frame, registrations + 1);
  const EventType = frame.ownerDocument.defaultView?.Event;
  if (registrations === 0 && EventType) frame.dispatchEvent(new EventType(previewRegistration));
  let registered = true;
  return () => {
    if (!registered) return;
    registered = false;
    const remaining = (previewFrames.get(frame) ?? 1) - 1;
    if (remaining) previewFrames.set(frame, remaining);
    else previewFrames.delete(frame);
  };
}

interface TooltipTarget {
  readonly element: HTMLElement;
  readonly label: string;
  readonly passive: boolean;
}

interface TooltipHover {
  readonly contains: (node: Node) => boolean;
  readonly cancelLeave: () => void;
  readonly leave: (dismiss: () => void) => void;
}

export function trackTooltipTargets(
  doc: Document,
  delay: number,
  notify: (target: TooltipTarget | null) => void,
  hover?: TooltipHover
): () => void {
  const view = doc.defaultView;
  if (!view) return () => {};
  const controller = new view.AbortController();
  const listen = { capture: true, signal: controller.signal };
  let target: HTMLElement | null = null;
  let storedTitle: string | null = null;
  let timer: number | undefined;
  let wasShown = false;

  function hide(): void {
    hover?.cancelLeave();
    if (timer !== undefined) view?.clearTimeout(timer);
    if (target && storedTitle !== null && !target.hasAttribute("title")) target.setAttribute("title", storedTitle);
    if (wasShown) notify(null);
    target = null;
    storedTitle = null;
    timer = undefined;
    wasShown = false;
  }

  const schedule = (eventTarget: EventTarget | null, wait: number) => {
    const element = eventTarget instanceof view.Element
      ? eventTarget.closest<HTMLElement>("[data-tooltip], [title]")
      : null;
    if (!element || element === target || element.closest("[inert]")) return;
    const isPreviewFrame = previewFrames.has(element);
    const label = element.dataset["tooltip"] ?? (isPreviewFrame ? null : element.getAttribute("title"));
    if (!label?.trim()) return;
    hide();
    target = element;
    storedTitle = isPreviewFrame ? null : element.getAttribute("title");
    if (storedTitle !== null) element.removeAttribute("title");
    timer = view.setTimeout(() => {
      if (target === element && element.isConnected) {
        wasShown = true;
        notify({ element, label, passive: element.hasAttribute("data-tooltip-passive") });
      }
    }, wait);
  };

  doc.addEventListener(previewRegistration, (event) => { if (event.target === target) hide(); }, listen);
  doc.addEventListener("pointerover", (event) => {
    if (event.pointerType === "touch") return;
    if (event.target instanceof view.Node && (target?.contains(event.target) || hover?.contains(event.target))) {
      hover?.cancelLeave();
    } else {
      schedule(event.target, delay);
    }
  }, listen);
  doc.addEventListener("pointerout", (event) => {
    if (event.pointerType === "touch") return;
    const next = event.relatedTarget;
    if (next instanceof view.Node && (target?.contains(next) || hover?.contains(next))) return;
    if (hover) hover.leave(hide);
    else hide();
  }, listen);
  doc.addEventListener("focusin", (event) => schedule(event.target, 0), listen);
  doc.addEventListener("focusout", hide, listen);
  doc.addEventListener("pointerdown", hide, listen);
  view.addEventListener("keydown", (event) => { if (event.key === "Escape") hide(); }, listen);
  view.addEventListener("scroll", (event) => {
    if (!(event.target instanceof view.Node) || !hover?.contains(event.target)) hide();
  }, listen);
  view.addEventListener("resize", hide, listen);
  view.addEventListener("pagehide", hide, listen);
  return () => { controller.abort(); hide(); };
}

export function installHelpraTooltips(
  doc: Document | undefined = typeof document === "undefined" ? undefined : document,
  options: HelpraTooltipOptions = {}
): () => void {
  if (!doc) return () => {};
  const layer = createTooltipLayer(doc, options);
  let described: HTMLElement | null = null;

  function describe(element: HTMLElement, show: boolean): void {
    const existing = element.getAttribute("aria-describedby")?.split(/\s+/).filter(Boolean) ?? [];
    const ids = existing.filter((id) => id !== layer.id);
    if (show) ids.push(layer.id);
    if (ids.length) element.setAttribute("aria-describedby", ids.join(" "));
    else element.removeAttribute("aria-describedby");
  }

  return trackTooltipTargets(doc, options.delay ?? 450, (target) => {
    if (described) describe(described, false);
    described = null;
    if (target && layer.show(target.element, target.label, target.element.getBoundingClientRect(), target.passive)) {
      described = target.element;
      describe(described, true);
    } else {
      layer.hide();
    }
  }, layer);
}
