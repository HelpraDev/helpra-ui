import { createTooltipLayer } from "./tooltip-layer.js";
import type { HelpraTooltipOptions, TooltipBounds } from "./tooltip-layer.js";
import { registerTooltipPreviewFrame, trackTooltipTargets } from "./tooltips.js";

const protocol = "helpra:preview-tooltip:v1";
const maxLabelLength = 500;

export interface HelpraTooltipBridgeOptions extends Omit<HelpraTooltipOptions, "delay"> {
  /** Defaults to the opaque origin of an iframe sandboxed without allow-same-origin. */
  readonly previewOrigin?: string | undefined;
}

export interface HelpraTooltipPreviewOptions {
  readonly targetOrigin: string;
  readonly delay?: number | undefined;
}

function field(value: unknown, name: string): unknown {
  return typeof value === "object" && value !== null ? Reflect.get(value, name) : undefined;
}

function readBounds(value: unknown): TooltipBounds | null {
  const left = field(value, "left");
  const top = field(value, "top");
  const width = field(value, "width");
  const height = field(value, "height");
  if (typeof left !== "number" || typeof top !== "number" || typeof width !== "number" || typeof height !== "number" ||
      ![left, top, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return null;
  return { left, top, width, height };
}

function boundsInHost(frame: HTMLIFrameElement, bounds: TooltipBounds): TooltipBounds | null {
  const rect = frame.getBoundingClientRect();
  const scaleX = frame.offsetWidth ? rect.width / frame.offsetWidth : 1;
  const scaleY = frame.offsetHeight ? rect.height / frame.offsetHeight : 1;
  const originX = rect.left + frame.clientLeft * scaleX;
  const originY = rect.top + frame.clientTop * scaleY;
  const left = Math.max(0, bounds.left);
  const top = Math.max(0, bounds.top);
  const right = Math.min(frame.clientWidth, bounds.left + bounds.width);
  const bottom = Math.min(frame.clientHeight, bounds.top + bounds.height);
  if (right <= left || bottom <= top) return null;
  return { left: originX + left * scaleX, top: originY + top * scaleY,
    width: (right - left) * scaleX, height: (bottom - top) * scaleY };
}

/** Listen only to the given iframe and paint its tooltip with the host theme. */
export function installHelpraTooltipBridge(frame: HTMLIFrameElement, options: HelpraTooltipBridgeOptions = {}): () => void {
  const doc = frame.ownerDocument;
  const view = doc.defaultView;
  if (!view) return () => {};
  const controller = new view.AbortController();
  const listen = { capture: true, signal: controller.signal };
  const layer = createTooltipLayer(doc, options);
  const expectedOrigin = options.previewOrigin ?? "null";
  const unregisterFrame = registerTooltipPreviewFrame(frame);

  view.addEventListener("message", (event) => {
    const source = frame.contentWindow;
    if (!source || event.source !== source || event.origin !== expectedOrigin) return;
    const data: unknown = event.data;
    if (field(data, "protocol") !== protocol) return;
    if (field(data, "kind") === "hide") {
      layer.leave(layer.hide);
    } else if (field(data, "kind") === "show") {
      const text = field(data, "label");
      const bounds = readBounds(field(data, "bounds"));
      if (typeof text !== "string" || !text.trim() || !bounds) return;
      const positioned = boundsInHost(frame, bounds);
      if (positioned) layer.show(frame, text.slice(0, maxLabelLength), positioned, field(data, "passive") === true);
      else layer.hide();
    }
  }, listen);
  view.addEventListener("scroll", (event) => {
    if (!(event.target instanceof view.Node) || !layer.contains(event.target)) layer.hide();
  }, listen);
  view.addEventListener("resize", layer.hide, listen);
  view.addEventListener("pointerdown", layer.hide, listen);
  view.addEventListener("keydown", (event) => { if (event.key === "Escape") layer.hide(); }, listen);
  frame.addEventListener("pointerleave", () => layer.leave(layer.hide), listen);
  doc.addEventListener("pointerover", (event) => {
    if (event.target instanceof view.Node && layer.contains(event.target)) layer.cancelLeave();
  }, listen);
  doc.addEventListener("pointerout", (event) => {
    if (!(event.target instanceof view.Node) || !layer.contains(event.target)) return;
    if (!(event.relatedTarget instanceof view.Node) || !layer.contains(event.relatedTarget)) layer.leave(layer.hide);
  }, listen);
  frame.addEventListener("load", layer.hide, listen);
  return () => { controller.abort(); unregisterFrame(); layer.hide(); };
}

/** Run in the preview document. Relay text and geometry to the specified parent origin. */
export function installHelpraTooltipPreview(doc: Document, { delay = 450, targetOrigin }: HelpraTooltipPreviewOptions): () => void {
  const view = doc.defaultView;
  if (!view || view.parent === view) return () => {};
  return trackTooltipTargets(doc, delay, (target) => {
    const data = target ? {
      kind: "show",
      label: target.label.slice(0, maxLabelLength),
      bounds: target.element.getBoundingClientRect().toJSON(),
      passive: target.passive
    } : { kind: "hide" };
    view.parent.postMessage({ ...data, protocol }, targetOrigin);
  });
}
