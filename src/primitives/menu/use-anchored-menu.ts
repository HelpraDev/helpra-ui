import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { FocusEvent, KeyboardEvent } from "react";
import { menuButtonKeyboard } from "../utils/context-menu-keyboard.js";
import { useAnchoredOverlay } from "../utils/use-anchored-overlay.js";
import { useOverlayDismissal } from "../utils/use-overlay-dismissal.js";

export function useAnchoredMenu(align: "start" | "end", portalContainer?: HTMLElement | null, disabled = false) {
  const [open, setIsOpen] = useState(false);
  const isOpen = open && !disabled;
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const keyboard = menuButtonKeyboard({ isOpen, root: rootRef, popup: popupRef, setOpen: setIsOpen });
  const overlay = useAnchoredOverlay({ open: isOpen, align, anchorRef: triggerRef, popupRef, portalContainer });

  const isInsideMenu = useCallback((target: Node | null): boolean => {
    return rootRef.current?.contains(target) === true || popupRef.current?.contains(target) === true;
  }, []);

  const closeMenu = useCallback((returnFocus = false) => {
    setIsOpen(false);
    if (returnFocus) triggerRef.current?.focus({ preventScroll: true });
  }, []);

  useOverlayDismissal({
    document: overlay.container?.ownerDocument ?? null,
    contains: isInsideMenu,
    onDismiss: (reason) => closeMenu(reason === "escape")
  });
  useEffect(() => {
    if (disabled) setIsOpen(false);
  }, [disabled]);

  function handleTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
    if (disabled) return;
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
