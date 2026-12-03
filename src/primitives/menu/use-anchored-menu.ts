import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { FocusEvent, KeyboardEvent } from "react";
import { menuButtonKeyboard } from "../utils/context-menu-keyboard.js";
import { markEscapeHandled } from "../utils/overlay-escape.js";
import { useAnchoredOverlay } from "../utils/use-anchored-overlay.js";

export function useAnchoredMenu(align: "start" | "end", portalContainer?: HTMLElement | null) {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const keyboard = menuButtonKeyboard({ isOpen, root: rootRef, popup: popupRef, setOpen: setIsOpen });
  const overlay = useAnchoredOverlay({ open: isOpen, align, anchorRef: triggerRef, popupRef, portalContainer });

  const isInsideMenu = useCallback((target: EventTarget | null): boolean => {
    return target instanceof Node &&
      (rootRef.current?.contains(target) === true || popupRef.current?.contains(target) === true);
  }, []);

  const closeMenu = useCallback((returnFocus = false) => {
    setIsOpen(false);
    if (returnFocus) triggerRef.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const viewport = triggerRef.current?.ownerDocument.defaultView;
    if (!isOpen || !viewport) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (!isInsideMenu(event.target)) closeMenu();
    };
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      markEscapeHandled(event);
      event.preventDefault();
      event.stopImmediatePropagation();
      closeMenu(true);
    };

    viewport.addEventListener("pointerdown", handlePointerDown);
    viewport.addEventListener("keydown", handleKeyDown, true);
    return () => {
      viewport.removeEventListener("pointerdown", handlePointerDown);
      viewport.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [closeMenu, isInsideMenu, isOpen]);

  function handleTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
    if (isOpen && event.key === "Tab") {
      closeMenu();
      return;
    }
    keyboard.onTriggerKeyDown(event);
  }

  function handleMenuKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key === "Tab") {
      // Tab order is relative to the trigger, including in a modal's focus trap.
      closeMenu(true);
      return;
    }
    keyboard.onMenuKeyDown(event);
  }

  function handleRootBlur(event: FocusEvent<HTMLDivElement>): void {
    if (isOpen && !isInsideMenu(event.relatedTarget)) closeMenu();
  }

  return {
    ...overlay,
    closeMenu,
    handleMenuKeyDown,
    handleRootBlur,
    handleTriggerClick: keyboard.onTriggerClick,
    handleTriggerKeyDown,
    isOpen,
    menuId,
    popupRef,
    rootRef,
    triggerRef
  };
}
