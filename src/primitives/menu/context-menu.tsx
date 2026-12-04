import { Copy, ExternalLink, Link2, RefreshCw } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent, ReactNode } from "react";
import { createPortal } from "react-dom";
import { resolveModalOwnerFromElement, viewportOverlayHost } from "../utils/overlay-portal.js";
import { copyText } from "../utils/copy-text.js";
import type { HelpraContextMenuAction, HelpraContextMenuItem, HelpraContextMenuRequest } from "./context-menu-items.js";
import { ContextMenuPopup } from "./context-menu-popup.js";

export type HelpraContextMenuOpenEvent =
  | MouseEvent
  | ReactKeyboardEvent<Element>
  | ReactMouseEvent<Element>;

type OpenMenu = (event: HelpraContextMenuOpenEvent, request: HelpraContextMenuRequest) => void;

interface MenuState {
  readonly id: number;
  readonly owner: Element | undefined;
  readonly ownerModalId: string | null;
  readonly nativeOwner: HTMLDialogElement | null;
  readonly request: HelpraContextMenuRequest;
  readonly pointerItems: readonly HelpraContextMenuItem[];
  readonly themeSource: Element;
  readonly trigger: HTMLElement | null;
  readonly x: number;
  readonly y: number;
}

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
  /** Return a request for a domain target, null to keep its browser menu, or undefined for the default menu. */
  readonly resolveItems?: ((target: Element, event: MouseEvent) => HelpraContextMenuRequest | null | undefined) | undefined;
}

export function HelpraContextMenuProvider({
  children,
  onCopyText,
  onOpenExternalUrl,
  onReload,
  pageActions,
  resolveItems
}: HelpraContextMenuProviderProps) {
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [loaded, setLoaded] = useState<{ readonly id: number; readonly items: readonly HelpraContextMenuItem[] }>();
  const sequence = useRef(0);
  const pageActionsRef = useRef(pageActions);
  pageActionsRef.current = pageActions;
  const resolveItemsRef = useRef(resolveItems);
  resolveItemsRef.current = resolveItems;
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
      const trigger =
        (target instanceof HTMLElement && target.closest<HTMLElement>("button, a[href], input, textarea, [tabindex]")) ||
        (event.currentTarget instanceof HTMLElement ? event.currentTarget : null);
      const themeSource = target ?? trigger;
      if (!themeSource) return;
      const pointerItems = pointerActionsFor(themeSource);
      if (!pointerItems.length && !(request.items ?? request.actions)?.length && !request.loadItems) return;
      event.preventDefault();
      event.stopPropagation();
      const ownerModalId = findOwnerModalId(target, trigger);
      const owner = ownerModalId === null ? undefined : Array.from(
        themeSource.ownerDocument.querySelectorAll("[data-modal-id]")
      ).find((element) => element.getAttribute("data-modal-id") === ownerModalId);
      const nativeOwner = themeSource.closest<HTMLDialogElement>("dialog[open]");
      setMenu({
        id: ++sequence.current, owner, ownerModalId, nativeOwner, request, pointerItems, themeSource, trigger,
        ...openingPointFor(event, trigger)
      });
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
      if (target === null) return;
      if (target.closest("[role='menu']")) {
        event.preventDefault();
        return;
      }
      const resolved = resolveItemsRef.current?.(target, event);
      if (resolved === null || (resolved === undefined && keepsBrowserMenu(target))) return;
      const actions: HelpraContextMenuAction[] = resolved === undefined ? [
        ...(pageActionsRef.current?.() ?? []),
        {
          group: "page",
          icon: RefreshCw,
          id: "reload-page",
          label: "Обновить",
          run: performReload
        }
      ] : [];
      open(event, resolved ?? { actions });
    };

    document.addEventListener("pointerdown", rememberPointer, true);
    document.addEventListener("contextmenu", openFallback);
    return () => {
      document.removeEventListener("pointerdown", rememberPointer, true);
      document.removeEventListener("contextmenu", openFallback);
    };
  }, [open, performReload]);

  useEffect(() => {
    if (!menu) return;
    const { owner, nativeOwner, themeSource } = menu;
    const doc = themeSource.ownerDocument;
    const controller = new AbortController();
    const isOwnerAvailable = () => themeSource.isConnected &&
      (!owner || owner.isConnected) &&
      (!nativeOwner || (nativeOwner.isConnected && nativeOwner.open));
    const dismissIfDetached = () => {
      if (isOwnerAvailable()) return;
      controller.abort();
      setMenu((current) => current?.id === menu.id ? null : current);
    };
    const observer = new MutationObserver(dismissIfDetached);
    observer.observe(doc, { childList: true, subtree: true });
    const sourceRoot = themeSource.getRootNode();
    if (sourceRoot !== doc) observer.observe(sourceRoot, { childList: true, subtree: true });
    if (nativeOwner) observer.observe(nativeOwner, { attributes: true, attributeFilter: ["open"] });
    dismissIfDetached();

    const load = menu.request.loadItems;
    const mayUpdate = () => !controller.signal.aborted && isOwnerAvailable();
    if (load) {
      void Promise.resolve().then(() => mayUpdate() ? load(controller.signal) : undefined).then((items) => {
        if (items && mayUpdate()) setLoaded({ id: menu.id, items });
      }).catch((error: unknown) => {
        if (mayUpdate()) menu.request.onLoadError?.(error);
      });
    }
    return () => {
      observer.disconnect();
      controller.abort();
    };
  }, [menu]);

  function close(returnFocus: boolean): void {
    setMenu(null);
    if (returnFocus && menu?.trigger?.isConnected) menu.trigger.focus({ preventScroll: true });
  }

  return (
    <ContextMenuContext.Provider value={open}>
      {children}
      {menu !== null
        ? createPortal(
          <ContextMenuPopup
            key={menu.id}
            items={[...menu.pointerItems, ...(loaded?.id === menu.id ? loaded.items : menu.request.items ?? menu.request.actions ?? [])]}
            modalOwner={menu.ownerModalId}
            onClose={close}
            point={menu}
            request={menu.request}
            source={menu.themeSource}
          />,
          viewportOverlayHost(menu.themeSource.ownerDocument, menu.themeSource)
        )
        : null}
    </ContextMenuContext.Provider>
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
