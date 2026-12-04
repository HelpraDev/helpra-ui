import type { KeyboardEvent, MouseEvent, RefObject } from "react";
import { markEscapeHandled } from "./overlay-escape.js";

const enabledMenuItemSelector =
  "[role='menuitem']:not([disabled]):not([aria-disabled='true']), [role='menuitemradio']:not([disabled]):not([aria-disabled='true']), [role='menuitemcheckbox']:not([disabled]):not([aria-disabled='true'])";
const pointerFocusAttribute = "data-pointer-focus";

export function handleContextMenuNavigation(
  event: KeyboardEvent<HTMLElement>,
  container: HTMLElement | null = event.currentTarget
): void {
  if (
    event.key !== "ArrowDown" &&
    event.key !== "ArrowUp" &&
    event.key !== "Home" &&
    event.key !== "End"
  ) {
    return;
  }

  const items = enabledMenuItemsIn(container);
  if (items.length === 0) {
    return;
  }

  event.preventDefault();
  const activeElement = container?.ownerDocument.activeElement;
  const active = activeElement instanceof HTMLElement ? activeElement : null;
  const currentIndex = active === null ? -1 : items.indexOf(active);
  const nextIndex = menuItemIndexForKey(event.key, currentIndex, items.length);
  items[nextIndex]?.focus();
}

export interface MenuButtonKeyboard {
  readonly onMenuKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  readonly onTriggerClick: (event: MouseEvent<HTMLButtonElement>) => void;
  readonly onTriggerKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
}

export function menuButtonKeyboard({
  isOpen,
  popup,
  root,
  setOpen
}: {
  readonly isOpen: boolean;
  readonly popup?: RefObject<HTMLElement | null>;
  readonly root: RefObject<HTMLElement | null>;
  readonly setOpen: (isOpen: boolean) => void;
}): MenuButtonKeyboard {
  const focusItemSoon = (edge: "first" | "last") => {
    window.requestAnimationFrame(() => {
      const items = enabledMenuItemsIn(popup?.current ?? root.current);
      const chosen = items.find((item) => item.getAttribute("aria-checked") === "true");
      (edge === "first" ? chosen ?? items[0] : items[items.length - 1])?.focus();
    });
  };

  return {
    onMenuKeyDown(event) {
      if (event.key === "Escape") {
        markEscapeHandled(event.nativeEvent);
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        const trigger = root.current?.querySelector<HTMLElement>("[aria-haspopup='menu'][aria-expanded='true']");
        trigger?.removeAttribute(pointerFocusAttribute);
        trigger?.focus();
        return;
      }

      handleContextMenuNavigation(event, popup?.current ?? root.current ?? event.currentTarget);
    },
    onTriggerClick(event) {
      setOpen(!isOpen);
      if (event.detail === 0) {
        if (!isOpen) focusItemSoon("first");
        return;
      }
      const trigger = event.currentTarget;
      trigger.setAttribute(pointerFocusAttribute, "");
      trigger.addEventListener("blur", () => trigger.removeAttribute(pointerFocusAttribute), { once: true });
    },
    onTriggerKeyDown(event) {
      if (event.key === "Escape") return;
      event.currentTarget.removeAttribute(pointerFocusAttribute);
      if (isOpen && (event.key === "Home" || event.key === "End")) {
        event.preventDefault();
        const items = enabledMenuItemsIn(popup?.current ?? root.current);
        (event.key === "Home" ? items[0] : items[items.length - 1])?.focus();
        return;
      }
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      setOpen(true);
      focusItemSoon(event.key === "ArrowUp" ? "last" : "first");
    }
  };
}

function enabledMenuItemsIn(element: HTMLElement | null): HTMLElement[] {
  return Array.from(element?.querySelectorAll<HTMLElement>(enabledMenuItemSelector) ?? []);
}

export function firstEnabledMenuItem(container: HTMLElement): HTMLElement | null {
  return container.querySelector<HTMLElement>(enabledMenuItemSelector);
}

function menuItemIndexForKey(key: string, currentIndex: number, itemCount: number): number {
  if (key === "Home") return 0;
  if (key === "End") return Math.max(0, itemCount - 1);
  if (key === "ArrowUp") return currentIndex <= 0 ? itemCount - 1 : currentIndex - 1;
  return currentIndex < 0 || currentIndex >= itemCount - 1 ? 0 : currentIndex + 1;
}
