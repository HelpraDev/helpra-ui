const handledEscapeEvents = new WeakSet<Event>();

export function markEscapeHandled(event: Event): void {
  handledEscapeEvents.add(event);
}

export function isEscapeHandled(event: Event): boolean {
  return event.defaultPrevented || handledEscapeEvents.has(event);
}

export function isInsideFloatingMenu(node: Node | null): boolean {
  if (node === null) return false;
  const element = node instanceof Element ? node : node.parentElement;
  return element !== null && element.closest("[data-helpra-floating-menu='true']") !== null;
}

interface ScrollLockEntry {
  count: number;
  readonly originalOverflow: string;
}

const scrollLocks = new WeakMap<Document, ScrollLockEntry>();

export function acquireModalScrollLock(doc: Document = document): void {
  const existing = scrollLocks.get(doc);
  if (existing !== undefined) {
    existing.count += 1;
    return;
  }
  scrollLocks.set(doc, {
    count: 1,
    originalOverflow: doc.body.style.overflow
  });
  doc.body.style.overflow = "hidden";
}

export function releaseModalScrollLock(doc: Document = document): void {
  const existing = scrollLocks.get(doc);
  if (existing === undefined) {
    return;
  }
  existing.count -= 1;
  if (existing.count <= 0) {
    scrollLocks.delete(doc);
    doc.body.style.overflow = existing.originalOverflow;
  }
}
