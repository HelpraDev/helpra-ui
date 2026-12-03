import { Check, ChevronDown, Info, Search, X } from "lucide-react";
import { Fragment, useCallback, useEffect, useId, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { createPortal } from "react-dom";
import { useAnchoredMenu } from "../../primitives/menu/use-anchored-menu.js";
import { cx } from "../../primitives/utils/cx.js";
import { useHelpraLabels } from "../../primitives/utils/labels.js";

export interface ObjectInfoPanelState {
  readonly close: () => void;
  readonly isOpen: boolean;
  readonly open: () => void;
  readonly panelId: string;
  readonly setWidth: (width: number) => void;
  readonly toggle: () => void;
  readonly width: number;
}

export function useObjectInfoPanel(defaultOpen = false, defaultWidth = 340): ObjectInfoPanelState {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [width, setWidth] = useState(defaultWidth);
  const panelId = useId();

  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);
  const toggle = useCallback(() => setIsOpen((current) => !current), []);

  return { close, isOpen, open, panelId, setWidth, toggle, width };
}

export interface ObjectInfoPanelProps {
  readonly children: ReactNode;
  readonly className?: string | undefined;
  readonly closeLabel?: string | undefined;
  readonly panel: ObjectInfoPanelState;
  readonly title: string;
}

export function ObjectInfoPanel({ children, className, closeLabel, panel, title }: ObjectInfoPanelProps) {
  const labels = useHelpraLabels();

  useEffect(() => {
    if (!panel.isOpen) return undefined;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        panel.close();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [panel]);

  if (!panel.isOpen) {
    return null;
  }

  return (
    <aside
      aria-label={title}
      className={cx("helpra-object-info-panel", className)}
      id={panel.panelId}
      style={{ "--helpra-info-panel-width": `${panel.width}px` } as CSSProperties}
    >
      <header className="helpra-object-info-panel__head">
        <h2>{title}</h2>
        <button
          aria-label={closeLabel ?? labels.closeDialog}
          className="helpra-object-header-tool"
          onClick={panel.close}
          type="button"
        >
          <X aria-hidden="true" size={16} strokeWidth={2} />
        </button>
      </header>
      <div className="helpra-object-info-panel__body">{children}</div>
    </aside>
  );
}

export interface ObjectHeaderToolsProps {
  readonly children?: ReactNode | undefined;
  readonly className?: string | undefined;
  readonly infoLabel?: string | undefined;
  readonly panel?: ObjectInfoPanelState | undefined;
}

export function ObjectHeaderTools({
  children,
  className,
  infoLabel = "Свойства",
  panel
}: ObjectHeaderToolsProps) {
  return (
    <div className={cx("helpra-object-header-tools", className)}>
      {children}
      {panel !== undefined ? (
        <button
          aria-controls={panel.panelId}
          aria-expanded={panel.isOpen}
          aria-label={infoLabel}
          className={cx("helpra-object-header-tool", panel.isOpen && "is-active")}
          onClick={panel.toggle}
          title={infoLabel}
          type="button"
        >
          <Info aria-hidden="true" size={16} strokeWidth={1.9} />
        </button>
      ) : null}
    </div>
  );
}

export interface WindowBarSliceCount {
  readonly accessibleLabel?: string | undefined;
  readonly value: string;
}

export interface WindowBarSliceOption<TId extends string = string> {
  readonly count?: WindowBarSliceCount | null | undefined;
  readonly id: TId;
  readonly label: string;
  readonly separatorBefore?: boolean | undefined;
}

export interface WindowBarSliceMenuProps<TId extends string = string> {
  readonly activeSliceLabel?: string | null | undefined;
  readonly baseLabel: string;
  readonly headingLevel?: 1 | 2 | undefined;
  readonly icon?: ReactNode | undefined;
  readonly menuLabel: string;
  readonly onSelect: (id: TId) => void;
  readonly options: readonly WindowBarSliceOption<TId>[];
  readonly portalContainer?: HTMLElement | null | undefined;
  readonly selectedId: TId;
  readonly titleId?: string | undefined;
  readonly triggerLabel: string;
}

export function WindowBarSliceMenu<TId extends string>({
  activeSliceLabel,
  baseLabel,
  headingLevel = 2,
  icon,
  menuLabel,
  onSelect,
  options,
  portalContainer,
  selectedId,
  titleId,
  triggerLabel
}: WindowBarSliceMenuProps<TId>) {
  const menu = useAnchoredMenu("start", portalContainer);
  const Heading = headingLevel === 1 ? "h1" : "h2";
  const triggerAriaLabel = activeSliceLabel ? `${triggerLabel}: ${activeSliceLabel}` : triggerLabel;

  return (
    <div className="helpra-slice-menu" onBlur={menu.handleRootBlur} ref={menu.rootRef}>
      <Heading className="helpra-slice-menu__heading" id={titleId}>
        <button
          aria-controls={menu.isOpen ? menu.menuId : undefined}
          aria-expanded={menu.isOpen}
          aria-haspopup="menu"
          aria-label={triggerAriaLabel}
          className="helpra-slice-menu__trigger"
          onClick={menu.handleTriggerClick}
          onKeyDown={menu.handleTriggerKeyDown}
          ref={menu.triggerRef}
          type="button"
        >
          {icon !== undefined ? <span className="helpra-slice-menu__icon">{icon}</span> : null}
          <span className="helpra-slice-menu__label">{baseLabel}</span>
          {activeSliceLabel ? (
            <>
              <span aria-hidden="true" className="helpra-slice-menu__sep">
                ·
              </span>
              <span className="helpra-slice-menu__active">{activeSliceLabel}</span>
            </>
          ) : null}
          <ChevronDown aria-hidden="true" className="helpra-slice-menu__chevron" size={14} strokeWidth={2} />
        </button>
      </Heading>
      {menu.container ? createPortal(
        <div
          aria-label={menuLabel}
          className="helpra-action-menu__popup helpra-anchored-overlay helpra-floating-surface helpra-slice-menu__popup"
          data-helpra-floating-menu="true"
          data-modal-portal={menu.modalOwner}
          id={menu.menuId}
          onKeyDown={menu.handleMenuKeyDown}
          ref={menu.popupRef}
          role="menu"
        >
          {options.map((option, index) => {
            const isSelected = option.id === selectedId;
            return (
              <Fragment key={option.id}>
                {index > 0 && option.separatorBefore ? (
                  <div className="helpra-action-menu__separator" role="separator" />
                ) : null}
                <button
                  aria-checked={isSelected}
                  className={cx("helpra-action-menu__item", isSelected && "is-checked")}
                  onClick={() => {
                    onSelect(option.id);
                    menu.closeMenu(true);
                  }}
                  role="menuitemradio"
                  tabIndex={-1}
                  type="button"
                >
                  <span className="helpra-action-menu__label">{option.label}</span>
                  {option.count ? (
                    <span
                      aria-label={option.count.accessibleLabel}
                      className="helpra-slice-menu__count"
                    >
                      {option.count.value}
                    </span>
                  ) : null}
                  {isSelected ? <Check aria-hidden="true" className="helpra-action-menu__check" size={14} strokeWidth={2.2} /> : null}
                </button>
              </Fragment>
            );
          })}
        </div>,
        menu.container
      ) : null}
    </div>
  );
}

export interface CompactRailControlsProps {
  readonly actions?: ReactNode | undefined;
  readonly className?: string | undefined;
  readonly onSearchChange?: ((value: string) => void) | undefined;
  readonly searchLabel?: string | undefined;
  readonly searchPlaceholder?: string | undefined;
  readonly searchValue?: string | undefined;
}

export function CompactRailControls({
  actions,
  className,
  onSearchChange,
  searchLabel = "Поиск",
  searchPlaceholder = "Поиск",
  searchValue
}: CompactRailControlsProps) {
  return (
    <div className={cx("helpra-compact-rail-controls", className)}>
      {onSearchChange !== undefined ? (
        <label className="helpra-compact-rail-search">
          <Search aria-hidden="true" size={14} strokeWidth={1.9} />
          <input
            aria-label={searchLabel}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder={searchPlaceholder}
            type="search"
            value={searchValue ?? ""}
          />
        </label>
      ) : null}
      {actions !== undefined && actions !== null ? (
        <div className="helpra-compact-rail-controls__actions">{actions}</div>
      ) : null}
    </div>
  );
}

export interface WorkspaceRailHeaderProps {
  readonly actions?: ReactNode | undefined;
  readonly className?: string | undefined;
  readonly count?: ReactNode | undefined;
  readonly countLabel?: string | undefined;
  readonly title: string;
  readonly titleAction?: ReactNode | undefined;
}

export function WorkspaceRailHeader({
  actions,
  className,
  count,
  countLabel,
  title,
  titleAction
}: WorkspaceRailHeaderProps) {
  return (
    <header className={cx("helpra-rail-header", className)}>
      <div className="helpra-rail-header__title-line">
        <div className="helpra-rail-header__title-group">
          <h2>{title}</h2>
          {count !== undefined && count !== null ? (
            <span aria-label={countLabel} className="helpra-rail-header__count">
              {count}
            </span>
          ) : null}
        </div>
        {titleAction}
      </div>
      {actions !== undefined && actions !== null ? (
        <div className="helpra-rail-header__actions">{actions}</div>
      ) : null}
    </header>
  );
}
