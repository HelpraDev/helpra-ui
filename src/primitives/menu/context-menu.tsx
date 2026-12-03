import { Copy, ExternalLink, Link2, RefreshCw } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { createContext, Fragment, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent, ReactNode } from "react";
import { createPortal } from "react-dom";
import { useClosingCopyRef } from "../modal/modal-closing.js";
import { handleContextMenuNavigation } from "../utils/context-menu-keyboard.js";
import { observeOverlayAppearance, resolveModalOwnerFromElement } from "../utils/overlay-portal.js";
import { copyText } from "../utils/copy-text.js";
import { cx } from "../utils/cx.js";
import { markEscapeHandled } from "../utils/overlay-escape.js";

export interface HelpraContextMenuAction {
  readonly disabledReason?: string | null | undefined;
  readonly group?: string | undefined;
  readonly icon?: LucideIcon | undefined;
  readonly id: string;
  readonly label: string;
  readonly run: () => void;
  readonly shortcut?: string | undefined;
  readonly title?: string | undefined;
}

export interface HelpraContextMenuRequest {
  readonly actions: readonly HelpraContextMenuAction[];
  readonly className?: string | undefined;
  readonly kind?: string | undefined;
  readonly privateTitle?: boolean | undefined;
  readonly title?: string | undefined;
}

export type HelpraContextMenuOpenEvent =
  | MouseEvent
  | ReactKeyboardEvent<Element>
  | ReactMouseEvent<Element>;

type OpenMenu = (event: HelpraContextMenuOpenEvent, request: HelpraContextMenuRequest) => void;

interface MenuState {
  readonly ownerModalId: string | null;
  readonly request: MenuRequest;
  readonly themeSource: Element | null;
  readonly trigger: HTMLElement | null;
  readonly x: number;
  readonly y: number;
}

type MenuRequest = HelpraContextMenuRequest;

function findOwnerModalId(target: Element | null, trigger: HTMLElement | null): string | null {
  const fromTarget = resolveModalOwnerFromElement(target);
  if (fromTarget !== null) return fromTarget;
  const fromTrigger = resolveModalOwnerFromElement(trigger);
  if (fromTrigger !== null) return fromTrigger;
  const active = typeof document !== "undefined" ? document.activeElement : null;
  return active instanceof Element ? resolveModalOwnerFromElement(active) : null;
}

const ContextMenuContext = createContext<OpenMenu | null>(null);
const viewportGap = 8;

function ignoreOpen(): void {}

export function useHelpraContextMenu(): OpenMenu {
  return useContext(ContextMenuContext) ?? ignoreOpen;
}

export interface HelpraContextMenuProviderProps {
  readonly children: ReactNode;
  readonly onCopyText?: ((text: string) => void | Promise<void>) | undefined;
  readonly onOpenExternalUrl?: ((url: string) => void) | undefined;
  readonly onReload?: (() => void) | undefined;
  readonly pageActions?: (() => readonly HelpraContextMenuAction[]) | undefined;
}

export function HelpraContextMenuProvider({
  children,
  onCopyText,
  onOpenExternalUrl,
  onReload,
  pageActions
}: HelpraContextMenuProviderProps) {
  const [menu, setMenu] = useState<MenuState | null>(null);
  const pageActionsRef = useRef(pageActions);
  pageActionsRef.current = pageActions;
  const callbacksRef = useRef({ onCopyText, onOpenExternalUrl, onReload });
  callbacksRef.current = { onCopyText, onOpenExternalUrl, onReload };

  const performCopy = useCallback((text: string) => {
    const custom = callbacksRef.current.onCopyText;
    if (custom !== undefined) {
      void custom(text);
      return;
    }
    void copyText(text);
  }, []);

  const performOpenExternal = useCallback((url: string) => {
    const custom = callbacksRef.current.onOpenExternalUrl;
    if (custom !== undefined) {
      custom(url);
      return;
    }
    if (typeof window !== "undefined") {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  }, []);

  const performReload = useCallback(() => {
    const custom = callbacksRef.current.onReload;
    if (custom !== undefined) {
      custom();
      return;
    }
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  }, []);

  const pointerActionsFor = useCallback(
    (target: Element): HelpraContextMenuAction[] => {
      const actions: HelpraContextMenuAction[] = [];
      const selection = typeof window !== "undefined" ? window.getSelection()?.toString().trim() ?? "" : "";
      if (selection.length > 0) {
        actions.push({
          group: "pointer",
          icon: Copy,
          id: "copy-selection",
          label: "Скопировать",
          run: () => performCopy(selection)
        });
      }
      const anchor = target.closest<HTMLAnchorElement>("a[href]");
      if (anchor !== null && anchor.href) {
        const href = anchor.href;
        actions.push(
          {
            group: "link",
            icon: ExternalLink,
            id: "open-link",
            label: "Открыть в новой вкладке",
            run: () => performOpenExternal(href)
          },
          {
            group: "link",
            icon: Link2,
            id: "copy-link",
            label: "Скопировать ссылку",
            run: () => performCopy(href)
          }
        );
      }
      return actions;
    },
    [performCopy, performOpenExternal]
  );

  const open = useCallback<OpenMenu>(
    (event, request) => {
      const target = event.target instanceof Element ? event.target : null;
      const actions = [...(target === null ? [] : pointerActionsFor(target)), ...request.actions];
      if (actions.length === 0) return;
      event.preventDefault();
      event.stopPropagation();
      const trigger =
        event.currentTarget instanceof HTMLElement
          ? event.currentTarget
          : event.target instanceof HTMLElement
            ? event.target
            : null;
      const ownerModalId = findOwnerModalId(target, trigger);
      setMenu({ ownerModalId, request: { ...request, actions }, themeSource: target ?? trigger, trigger, ...openingPointFor(event, trigger) });
    },
    [pointerActionsFor]
  );

  useEffect(() => {
    let lastPointerType = "mouse";
    const rememberPointer = (event: PointerEvent) => {
      lastPointerType = event.pointerType;
    };
    const openFallback = (event: MouseEvent) => {
      if (event.defaultPrevented || lastPointerType === "touch") return;
      const target = event.target instanceof Element ? event.target : null;
      if (target === null || keepsBrowserMenu(target)) return;
      if (target.closest("[role='menu']")) {
        event.preventDefault();
        return;
      }
      const actions: HelpraContextMenuAction[] = [
        ...pointerActionsFor(target),
        ...(pageActionsRef.current?.() ?? []),
        {
          group: "page",
          icon: RefreshCw,
          id: "reload-page",
          label: "Обновить",
          run: performReload
        }
      ];
      if (actions.length === 0) return;
      event.preventDefault();
      const trigger = target instanceof HTMLElement ? target : null;
      const ownerModalId = findOwnerModalId(target, trigger);
      setMenu({
        ownerModalId,
        request: { actions },
        themeSource: target,
        trigger,
        x: event.clientX,
        y: event.clientY
      });
    };

    document.addEventListener("pointerdown", rememberPointer, true);
    document.addEventListener("contextmenu", openFallback);
    return () => {
      document.removeEventListener("pointerdown", rememberPointer, true);
      document.removeEventListener("contextmenu", openFallback);
    };
  }, [performReload, pointerActionsFor]);

  const close = useCallback(() => {
    setMenu((current) => {
      if (current?.trigger && current.trigger.isConnected) {
        current.trigger.focus({ preventScroll: true });
      }
      return null;
    });
  }, []);

  return (
    <ContextMenuContext.Provider value={open}>
      {children}
      {menu !== null && typeof document !== "undefined"
        ? createPortal(<ContextMenuPopup menu={menu} onClose={close} />, document.body)
        : null}
    </ContextMenuContext.Provider>
  );
}

function ContextMenuPopup({ menu, onClose }: { readonly menu: MenuState; readonly onClose: () => void }) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const closingRef = useClosingCopyRef<HTMLDivElement>();
  const [coords, setCoords] = useState({ left: menu.x, top: menu.y });

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (el === null) return;
    const stopObservingAppearance = observeOverlayAppearance(menu.themeSource, el);
    const rect = el.getBoundingClientRect();
    const maxLeft = Math.max(viewportGap, window.innerWidth - rect.width - viewportGap);
    const maxTop = Math.max(viewportGap, window.innerHeight - rect.height - viewportGap);
    setCoords({
      left: Math.min(Math.max(viewportGap, menu.x), maxLeft),
      top: Math.min(Math.max(viewportGap, menu.y), maxTop)
    });
    const firstItem = el.querySelector<HTMLElement>("[role='menuitem']:not(:disabled)");
    firstItem?.focus();
    return stopObservingAppearance;
  }, [menu]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && menuRef.current?.contains(event.target)) return;
      onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        markEscapeHandled(event);
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation?.();
        onClose();
      }
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [onClose]);

  const { request } = menu;
  let lastGroup: string | undefined;

  return (
    <div
      className={cx("helpra-context-menu", "helpra-floating-surface", request.className)}
      data-helpra-floating-menu="true"
      data-modal-owner={menu.ownerModalId ?? undefined}
      data-modal-portal={menu.ownerModalId !== null ? "true" : undefined}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          markEscapeHandled(event.nativeEvent);
          event.preventDefault();
          event.stopPropagation();
          onClose();
          return;
        }
        handleContextMenuNavigation(event);
      }}
      ref={(node) => {
        menuRef.current = node;
        closingRef(node);
      }}
      role="menu"
      style={{ left: `${coords.left}px`, top: `${coords.top}px` }}
    >
      {request.kind || request.title ? (
        <div className="helpra-context-menu__header">
          {request.kind ? <span className="helpra-context-menu__kind">{request.kind}</span> : null}
          {request.title ? (
            <strong className="helpra-context-menu__title" data-private={request.privateTitle ? "" : undefined}>
              {request.title}
            </strong>
          ) : null}
        </div>
      ) : null}
      {request.actions.map((action, index) => {
        const showSeparator = index > 0 && action.group !== lastGroup;
        lastGroup = action.group;
        const Icon = action.icon;
        const disabled = Boolean(action.disabledReason);
        return (
          <Fragment key={action.id}>
            {showSeparator ? <div className="helpra-context-menu__separator" role="separator" /> : null}
            <button
              aria-disabled={disabled || undefined}
              className="helpra-context-menu__item"
              disabled={disabled}
              onClick={() => {
                if (disabled) return;
                onClose();
                action.run();
              }}
              role="menuitem"
              title={action.disabledReason ?? action.title}
              type="button"
            >
              {Icon ? <Icon aria-hidden="true" size={15} strokeWidth={1.9} /> : null}
              <span className="helpra-context-menu__label">{action.label}</span>
              {action.shortcut ? <kbd className="helpra-context-menu__shortcut">{action.shortcut}</kbd> : null}
            </button>
          </Fragment>
        );
      })}
    </div>
  );
}

function keepsBrowserMenu(target: Element): boolean {
  return target.closest("input, textarea, select, [contenteditable='true'], [contenteditable='']") !== null;
}

function openingPointFor(event: HelpraContextMenuOpenEvent, trigger: HTMLElement | null): { x: number; y: number } {
  if ("clientX" in event && (event.clientX !== 0 || event.clientY !== 0)) {
    return { x: event.clientX, y: event.clientY };
  }
  if (trigger !== null) {
    const rect = trigger.getBoundingClientRect();
    return { x: rect.left, y: rect.bottom + 4 };
  }
  return { x: viewportGap, y: viewportGap };
}
