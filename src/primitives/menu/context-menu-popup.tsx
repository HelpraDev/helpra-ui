import { Check, ChevronRight } from "lucide-react";
import { Fragment, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode, RefObject } from "react";
import { createPortal } from "react-dom";
import { cx } from "../utils/cx.js";
import { firstEnabledMenuItem, handleContextMenuNavigation } from "../utils/context-menu-keyboard.js";
import { observeOverlayAppearance, showOverlayPopover } from "../utils/overlay-portal.js";
import { useAnchoredOverlay } from "../utils/use-anchored-overlay.js";
import { useOverlayDismissal } from "../utils/use-overlay-dismissal.js";
import type { HelpraContextMenuItem, HelpraContextMenuRequest } from "./context-menu-items.js";

interface MenuBranch {
  readonly id: string;
  readonly anchor: HTMLButtonElement;
  readonly focusChild: boolean;
}

interface MenuPanelProps {
  readonly items: readonly HelpraContextMenuItem[];
  readonly path: readonly MenuBranch[];
  readonly setPath: (path: readonly MenuBranch[]) => void;
  readonly modalOwner: string | null;
  readonly onClose: (returnFocus: boolean) => void;
  readonly panels: Map<number, HTMLDivElement>;
  readonly level: number;
}

interface ContextMenuPopupProps {
  readonly items: readonly HelpraContextMenuItem[];
  readonly modalOwner: string | null;
  readonly onClose: (returnFocus: boolean) => void;
  readonly point: { readonly x: number; readonly y: number };
  readonly request: HelpraContextMenuRequest;
  readonly source: Element;
}

const viewportMargin = 8;

export function ContextMenuPopup({ items, modalOwner, onClose, point, request, source }: ContextMenuPopupProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const panels = useRef(new Map<number, HTMLDivElement>());
  const [path, setPath] = useState<readonly MenuBranch[]>([]);

  useLayoutEffect(() => {
    const popup = menuRef.current;
    const view = source.ownerDocument.defaultView;
    if (!popup || !view) return;
    const stopObserving = observeOverlayAppearance(source, popup);
    const hidePopover = showOverlayPopover(popup);
    const place = () => {
      const rect = popup.getBoundingClientRect();
      const maxLeft = view.innerWidth - rect.width - viewportMargin;
      const maxTop = view.innerHeight - rect.height - viewportMargin;
      popup.style.left = `${Math.max(viewportMargin, Math.min(point.x, maxLeft))}px`;
      popup.style.top = `${Math.max(viewportMargin, Math.min(point.y, maxTop))}px`;
    };
    place();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    observer?.observe(popup);
    view.addEventListener("resize", place);
    return () => {
      stopObserving();
      hidePopover();
      observer?.disconnect();
      view.removeEventListener("resize", place);
    };
  }, [point, source]);

  useOverlayDismissal({
    document: source.ownerDocument,
    contains: (target) => Array.from(panels.current.values()).some((panel) => panel.contains(target)),
    onDismiss(reason) {
      const branch = path.at(-1);
      if (reason === "escape" && branch?.anchor.isConnected) {
        setPath(path.slice(0, -1));
        branch.anchor.focus({ preventScroll: true });
      } else {
        onClose(reason === "escape");
      }
    }
  });

  return (
    <MenuPanel
      className={request.className}
      focusOnOpen
      heading={request.kind || request.title ? (
        <div className="helpra-context-menu__header" role="presentation">
          {request.kind ? <span className="helpra-context-menu__kind">{request.kind}</span> : null}
          {request.title ? (
            <strong className="helpra-context-menu__title" data-private={request.privateTitle ? "" : undefined}>
              {request.title}
            </strong>
          ) : null}
        </div>
      ) : null}
      items={items}
      level={0}
      modalOwner={modalOwner}
      onClose={onClose}
      panels={panels.current}
      path={path}
      popupRef={menuRef}
      setPath={setPath}
    />
  );
}

function ContextSubmenu({ branch, ...props }: MenuPanelProps & { readonly branch: MenuBranch }) {
  const anchorRef = useRef(branch.anchor);
  const popupRef = useRef<HTMLDivElement>(null);
  const overlay = useAnchoredOverlay({ open: true, anchorRef, popupRef, align: "start", gap: 0, placement: "submenu" });
  return overlay.container ? createPortal(
    <MenuPanel {...props} focusOnOpen={branch.focusChild} label={branch.anchor.textContent ?? undefined} popupRef={popupRef} />,
    overlay.container
  ) : null;
}

function MenuPanel({
  className,
  focusOnOpen,
  heading,
  items,
  label,
  level,
  modalOwner,
  onClose,
  panels,
  path,
  popupRef,
  setPath
}: MenuPanelProps & {
  readonly className?: string | undefined;
  readonly focusOnOpen: boolean;
  readonly heading?: ReactNode;
  readonly label?: string | undefined;
  readonly popupRef: RefObject<HTMLDivElement | null>;
}) {
  const branch = path[level];
  const submenu = items.find((item) => item.id === branch?.id && item.type === "submenu" && !item.disabled && !item.disabledReason);
  const previousItems = useRef<readonly HelpraContextMenuItem[]>(items);

  useLayoutEffect(() => {
    const popup = popupRef.current;
    if (!popup || !focusOnOpen) return;
    const initial = firstEnabledMenuItem(popup) ?? popup;
    initial.focus({ preventScroll: true });
  }, [focusOnOpen, popupRef]);

  useLayoutEffect(() => {
    const popup = popupRef.current;
    if (popup && items !== previousItems.current && popup.ownerDocument.activeElement === popup.ownerDocument.body) {
      (firstEnabledMenuItem(popup) ?? popup).focus({ preventScroll: true });
    }
    previousItems.current = items;
    if (branch && !submenu) setPath(path.slice(0, level));
  }, [branch, items, level, path, popupRef, setPath, submenu]);

  function openBranch(id: string, anchor: HTMLButtonElement, focusChild: boolean): void {
    if (branch?.id === id) {
      const childPanel = panels.get(level + 1);
      if (focusChild && childPanel) (firstEnabledMenuItem(childPanel) ?? childPanel).focus();
      return;
    }
    setPath([...path.slice(0, level), { id, anchor, focusChild }]);
  }

  function navigate(event: KeyboardEvent<HTMLDivElement>): void {
    // Submenus are React descendants across portals. A keystroke belongs to one panel.
    if (event.key === "ArrowLeft" && level > 0) {
      event.stopPropagation();
      event.preventDefault();
      path[level - 1]?.anchor.focus({ preventScroll: true });
      setPath(path.slice(0, level - 1));
    } else if (!event.defaultPrevented) {
      handleContextMenuNavigation(event);
      if (event.defaultPrevented) {
        const active = event.currentTarget.ownerDocument.activeElement;
        if (branch && active !== branch.anchor) setPath(path.slice(0, level));
        event.stopPropagation();
      }
    }
  }

  let previous: HelpraContextMenuItem | undefined;
  return (
    <div
      aria-label={label}
      className={cx("helpra-context-menu", "helpra-anchored-overlay", "helpra-floating-surface", className)}
      data-helpra-floating-menu="true"
      data-modal-owner={modalOwner ?? undefined}
      data-modal-portal={modalOwner !== null ? "true" : undefined}
      onKeyDown={navigate}
      ref={(node) => {
        popupRef.current = node;
        if (node) panels.set(level, node);
        else panels.delete(level);
      }}
      role="menu"
      tabIndex={-1}
    >
      {heading}
      {items.map((item) => {
        const before = previous;
        previous = item;
        if (item.type === "separator") return <MenuSeparator key={item.id} />;
        const separate = before && before.type !== "separator" && before.group !== item.group;
        const disabled = item.disabled || Boolean(item.disabledReason);
        const Icon = item.icon;
        return (
          <Fragment key={item.id}>
            {separate ? <MenuSeparator /> : null}
            <button
              aria-checked={item.type === "radio" ? item.checked : undefined}
              aria-disabled={disabled || undefined}
              aria-expanded={item.type === "submenu" ? branch?.id === item.id : undefined}
              aria-haspopup={item.type === "submenu" ? "menu" : undefined}
              className="helpra-context-menu__item"
              disabled={disabled}
              onClick={(event) => {
                if (disabled) return;
                if (item.type === "submenu") openBranch(item.id, event.currentTarget, true);
                else { onClose(true); item.run(); }
              }}
              onKeyDown={(event) => {
                if (event.key !== "ArrowRight" || item.type !== "submenu") return;
                event.preventDefault();
                event.stopPropagation();
                openBranch(item.id, event.currentTarget, true);
              }}
              onPointerEnter={(event) => {
                if (event.pointerType === "touch") return;
                if (!disabled && item.type === "submenu") openBranch(item.id, event.currentTarget, false);
                else if (branch) setPath(path.slice(0, level));
              }}
              role={item.type === "radio" ? "menuitemradio" : "menuitem"}
              title={item.disabledReason ?? item.title}
              type="button"
            >
              {Icon ? <Icon aria-hidden="true" size={15} strokeWidth={1.9} /> : null}
              <span className="helpra-context-menu__label">
                <span>{item.label}</span>
                {item.description ? <span className="helpra-context-menu__description">{item.description}</span> : null}
              </span>
              {item.shortcut ? <kbd className="helpra-context-menu__shortcut">{item.shortcut}</kbd> : null}
              {item.type === "radio" && item.checked ? <Check aria-hidden="true" size={14} /> : null}
              {item.type === "submenu" ? <ChevronRight aria-hidden="true" size={14} /> : null}
            </button>
          </Fragment>
        );
      })}
      {branch && submenu?.type === "submenu" ? (
        <ContextSubmenu key={branch.id} branch={branch} items={submenu.items} level={level + 1}
          modalOwner={modalOwner} onClose={onClose} panels={panels} path={path} setPath={setPath} />
      ) : null}
    </div>
  );
}

function MenuSeparator() {
  return <div className="helpra-context-menu__separator" role="separator" />;
}
