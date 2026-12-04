type ModalDocument = Pick<Document, "querySelectorAll">;

interface ModalActivation {
  readonly dialog: HTMLElement;
  readonly backdrop: HTMLElement;
  readonly order: number;
  readonly nativeAncestors: readonly HTMLDialogElement[];
}

const managedDialogSelector = ".helpra-modal[data-modal-id]";
const modalSelector = ':is([role="dialog"], [role="alertdialog"])[aria-modal="true"]';
const stackIndexProperty = "--helpra-modal-stack-index";
const activeDialogs = new WeakMap<ModalDocument, ModalActivation[]>();

export function activateModalDialog(dialog: HTMLElement, backdrop: HTMLElement): () => boolean {
  const doc = dialog.ownerDocument;
  const stack = activeDialogs.get(doc) ?? [];
  const nativeAncestors: HTMLDialogElement[] = [];
  for (let ancestor = dialog.closest<HTMLDialogElement>("dialog"); ancestor;
    ancestor = ancestor.parentElement?.closest<HTMLDialogElement>("dialog") ?? null) {
    nativeAncestors.push(ancestor);
  }

  const entry = { dialog, backdrop, order: (stack.at(-1)?.order ?? 0) + 1, nativeAncestors };
  activeDialogs.set(doc, stack);
  stack.push(entry);
  backdrop.style.setProperty(stackIndexProperty, String(entry.order));

  return () => {
    const index = stack.indexOf(entry);
    if (index < 0) return false;
    const native = activeNativeModal(doc);
    const wasTopmost = topActivation(stack, native, entry) === entry && !hasUpperConsumerModal(doc, native, entry);
    stack.splice(index, 1);
    backdrop.style.removeProperty(stackIndexProperty);
    if (!stack.length) activeDialogs.delete(doc);
    return wasTopmost;
  };
}

function topActivation(
  stack: readonly ModalActivation[],
  native: HTMLDialogElement | null,
  closing?: ModalActivation
): ModalActivation | undefined {
  for (let index = stack.length - 1; index >= 0; index -= 1) {
    const entry = stack[index];
    if (!entry) continue;
    if (entry.dialog.isConnected) {
      if (!native || native.contains(entry.dialog)) return entry;
    } else if (entry === closing && (!native || entry.nativeAncestors.includes(native))) {
      // React can detach the dialog before its layout-effect cleanup runs.
      return entry;
    }
  }
  return undefined;
}

export function isMountingModalTarget(target: EventTarget | null, doc: Document): boolean {
  const ElementType = doc.defaultView?.Element;
  if (!ElementType || !(target instanceof ElementType)) return false;
  const dialog = target.closest(managedDialogSelector);
  return dialog !== null && !activeDialogs.get(doc)?.some((entry) => entry.dialog === dialog);
}

export function isTopmostModalDialog(
  dialog: HTMLElement,
  doc: ModalDocument = dialog.ownerDocument
): boolean {
  const native = activeNativeModal(dialog.ownerDocument);
  const stack = activeDialogs.get(doc);
  if (stack) {
    const top = topActivation(stack, native);
    return top?.dialog === dialog && !hasUpperConsumerModal(dialog.ownerDocument, native, top);
  }
  const dialogs = Array.from(doc.querySelectorAll<HTMLElement>(modalSelector));
  return dialogs.filter((candidate) => (!native || native.contains(candidate)) && isVisible(candidate)).at(-1) === dialog;
}

function hasUpperConsumerModal(doc: Document, native: HTMLDialogElement | null, entry: ModalActivation): boolean {
  const scope = native ?? doc;
  const view = doc.defaultView;
  const supportsPopover = view?.CSS?.supports?.("selector(:popover-open)") ?? false;
  const { backdrop } = entry;
  // React can detach the backdrop before cleanup clears the popover attribute.
  const managedPopover = supportsPopover && (backdrop.isConnected
    ? backdrop.matches(":popover-open")
    : backdrop.hasAttribute("popover"));
  const managedLayer = managedPopover ? backdrop : null;
  for (const consumer of scope.querySelectorAll<HTMLElement>(modalSelector)) {
    if (consumer.matches(managedDialogSelector) || consumer.contains(entry.dialog) || !isVisible(consumer)) continue;
    const layer = supportsPopover ? consumer.closest<HTMLElement>(":popover-open") : null;
    if (managedLayer && !layer) continue;
    if (layer && layer !== managedLayer) {
      if (!managedLayer) return true;
      const hitLayer = hitAtCenter(consumer, doc)?.closest(":popover-open");
      // Separate popovers paint in top-layer order, which is independent of DOM order.
      if (hitLayer === layer) return true;
      if (hitLayer === managedLayer) continue;
    } else if (!layer && backdrop.isConnected) {
      const hit = hitAtCenter(consumer, doc);
      if (consumer.contains(hit)) return true;
      if (backdrop.contains(hit)) continue;
    }
    if (consumer.contains(doc.activeElement)) return true;
    if (entry.dialog.isConnected &&
        (entry.dialog.compareDocumentPosition(consumer) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0) return true;
  }
  return false;
}

function isVisible(dialog: HTMLElement): boolean {
  if (dialog.closest("[hidden], [inert], [aria-hidden='true']")) return false;
  const view = dialog.ownerDocument.defaultView;
  if (!view) return true;
  const { visibility } = view.getComputedStyle(dialog);
  if (visibility === "hidden" || visibility === "collapse") return false;
  for (let element: HTMLElement | null = dialog; element; element = element.parentElement) {
    if (view.getComputedStyle(element).display === "none") return false;
  }
  return true;
}

function hitAtCenter(element: HTMLElement, doc: Document): Element | null {
  const view = doc.defaultView;
  if (!view || typeof doc.elementFromPoint !== "function") return null;
  const rect = element.getBoundingClientRect();
  const left = Math.max(0, rect.left);
  const right = Math.min(view.innerWidth, rect.right);
  const top = Math.max(0, rect.top);
  const bottom = Math.min(view.innerHeight, rect.bottom);
  return right > left && bottom > top ? doc.elementFromPoint((left + right) / 2, (top + bottom) / 2) : null;
}

export function activeNativeModal(doc: Document): HTMLDialogElement | null {
  if (!doc.querySelector("dialog[open]")) return null;
  try {
    const dialogs = Array.from(doc.querySelectorAll<HTMLDialogElement>("dialog:modal")).reverse();
    const focused = doc.activeElement;
    return dialogs.find((dialog) => dialog.contains(focused)) ?? dialogs[0] ?? null;
  } catch {
    // Browsers without :modal do not expose the native modal boundary.
    return null;
  }
}
