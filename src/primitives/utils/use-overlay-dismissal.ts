import { useLayoutEffect, useRef } from "react";
import { isEscapeHandled, markEscapeHandled } from "./overlay-escape.js";

interface OverlayDismissalOptions {
  readonly document: Document | null;
  readonly contains: (target: Node) => boolean;
  readonly onDismiss: (reason: "escape" | "outside") => void;
}

const consumedPresses = new WeakSet<Event>();
const dismissalStacks = new WeakMap<Document, OverlayDismissalOptions[]>();

export function isOverlayPressHandled(event: Event): boolean {
  return consumedPresses.has(event);
}

function registerDismissal(doc: Document, entry: OverlayDismissalOptions): () => void {
  const view = doc.defaultView;
  if (!view) return () => {};
  const stack = dismissalStacks.get(doc) ?? [];
  dismissalStacks.set(doc, stack);
  stack.push(entry);
  const NodeType = view.Node;

  function onPointerDown(event: PointerEvent): void {
    if (stack.at(-1) !== entry || isOverlayPressHandled(event) || !event.target) return;
    if (!(event.target instanceof NodeType) || entry.contains(event.target)) return;
    consumedPresses.add(event);
    entry.onDismiss("outside");
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (stack.at(-1) !== entry || event.key !== "Escape" || isEscapeHandled(event)) return;
    markEscapeHandled(event);
    event.preventDefault();
    event.stopPropagation();
    entry.onDismiss("escape");
  }

  view.addEventListener("pointerdown", onPointerDown, true);
  view.addEventListener("keydown", onKeyDown, true);
  return () => {
    stack.splice(stack.indexOf(entry), 1);
    view.removeEventListener("pointerdown", onPointerDown, true);
    view.removeEventListener("keydown", onKeyDown, true);
  };
}

/** Register a portaled overlay for innermost-first Escape and outside press handling. */
export function useOverlayDismissal(options: OverlayDismissalOptions): void {
  const latest = useRef(options);
  const doc = options.document;
  useLayoutEffect(() => {
    latest.current = options;
  });
  useLayoutEffect(() => {
    if (!doc) return;
    return registerDismissal(doc, {
      document: doc,
      contains: (target) => latest.current.contains(target),
      onDismiss: (reason) => latest.current.onDismiss(reason)
    });
  }, [doc]);
}
