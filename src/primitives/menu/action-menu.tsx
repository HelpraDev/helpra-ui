import { Check, MoreHorizontal } from "lucide-react";
import { Fragment } from "react";
import type { ButtonHTMLAttributes, ComponentPropsWithRef, ReactNode } from "react";
import { createPortal } from "react-dom";
import { cx } from "../utils/cx.js";
import { useHelpraLabels } from "../utils/labels.js";
import { useAnchoredMenu } from "./use-anchored-menu.js";

export interface ActionMenuItem {
  readonly checked?: boolean | undefined;
  readonly danger?: boolean | undefined;
  readonly disabled?: boolean | undefined;
  readonly icon?: ReactNode | undefined;
  readonly id: string;
  readonly label: ReactNode;
  readonly onSelect: () => void;
  readonly separatorBefore?: boolean | undefined;
  readonly shortcut?: string | undefined;
}

export interface ActionMenuSection {
  readonly id?: string | undefined;
  readonly items: readonly ActionMenuItem[];
  readonly label?: ReactNode | undefined;
}

export type ActionMenuVariant = "default" | "tree";
export type ActionMenuAlign = "start" | "end";
export type ActionMenuTriggerAppearance = "auto" | "plain" | "select";
export type ActionMenuTriggerProps = ComponentPropsWithRef<"button">;

export interface ActionMenuProps {
  readonly align?: ActionMenuAlign | undefined;
  readonly className?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly items?: readonly ActionMenuItem[] | undefined;
  readonly menuLabel?: string | undefined;
  /** Viewport-level host. An enclosing native dialog takes precedence. */
  readonly portalContainer?: HTMLElement | null | undefined;
  readonly popupClassName?: string | undefined;
  /** Render a button and forward the supplied ref, ARIA attributes and handlers to it. */
  readonly renderTrigger?: ((props: ActionMenuTriggerProps) => ReactNode) | undefined;
  readonly sections?: readonly ActionMenuSection[] | undefined;
  readonly trigger?: ReactNode | undefined;
  readonly triggerAppearance?: ActionMenuTriggerAppearance | undefined;
  readonly triggerClassName?: string | undefined;
  readonly triggerLabel?: string | undefined;
  readonly triggerProps?: Omit<ButtonHTMLAttributes<HTMLButtonElement>,
    "children" | "disabled" | "aria-controls" | "aria-expanded" | "aria-haspopup" | "type"> | undefined;
  readonly triggerTitle?: string | undefined;
  readonly variant?: ActionMenuVariant | undefined;
}

/**
 * Anchored popover action menu with full keyboard navigation (ArrowUp/Down, Home/End,
 * Escape with focus return to trigger), optional grouped `sections`, and theme-aware surface elevation.
 */
export function ActionMenu({
  align = "end",
  className,
  disabled = false,
  items,
  menuLabel,
  portalContainer,
  popupClassName,
  renderTrigger,
  sections,
  trigger,
  triggerAppearance = "auto",
  triggerClassName,
  triggerLabel,
  triggerProps,
  triggerTitle,
  variant = "default"
}: ActionMenuProps) {
  const labels = useHelpraLabels();
  const menu = useAnchoredMenu(align, portalContainer, disabled);

  const normalizedSections: readonly ActionMenuSection[] =
    sections !== undefined
      ? sections.filter((section) => section.items.length > 0)
      : items !== undefined && items.length > 0
        ? [{ id: "default", items }]
        : [];

  const allItems = normalizedSections.flatMap((section) => section.items);
  const effectiveTriggerLabel = triggerLabel ?? labels.menuOpen;
  const hasRadioItems = allItems.some((item) => item.checked !== undefined);
  const isSelectionTrigger =
    triggerAppearance === "select" || (triggerAppearance === "auto" && hasRadioItems);
  const buttonProps: ActionMenuTriggerProps = {
    ...triggerProps,
    "aria-controls": menu.isOpen ? menu.menuId : undefined,
    "aria-expanded": menu.isOpen,
    "aria-haspopup": "menu",
    "aria-label": triggerProps?.["aria-label"] ?? (trigger === undefined ? effectiveTriggerLabel : triggerLabel),
    children: trigger ?? <MoreHorizontal aria-hidden="true" size={16} strokeWidth={1.9} />,
    className: cx(
      "helpra-action-menu__trigger",
      isSelectionTrigger && "helpra-action-menu__trigger--select",
      triggerClassName,
      triggerProps?.className
    ),
    disabled,
    onClick(event) {
      triggerProps?.onClick?.(event);
      if (!disabled && !event.defaultPrevented) menu.handleTriggerClick(event);
    },
    onKeyDown(event) {
      triggerProps?.onKeyDown?.(event);
      if (!event.defaultPrevented) menu.handleTriggerKeyDown(event);
    },
    ref: menu.triggerRef,
    title: triggerTitle ?? triggerProps?.title ?? effectiveTriggerLabel,
    type: "button"
  };

  function renderMenuItem(item: ActionMenuItem, index: number) {
    const isRadio = item.checked !== undefined;
    return (
      <Fragment key={item.id}>
        {index > 0 && item.separatorBefore ? (
          <div className="helpra-action-menu__separator" role="separator" />
        ) : null}
        <button
          aria-checked={isRadio ? item.checked : undefined}
          aria-disabled={item.disabled || undefined}
          className={cx(
            "helpra-action-menu__item",
            item.danger && "is-danger",
            item.checked && "is-checked"
          )}
          disabled={item.disabled}
          onClick={() => {
            if (item.disabled) return;
            menu.closeMenu(true);
            item.onSelect();
          }}
          role={isRadio ? "menuitemradio" : "menuitem"}
          tabIndex={-1}
          type="button"
        >
          {item.icon !== undefined ? (
            <span aria-hidden="true" className="helpra-action-menu__icon">
              {item.icon}
            </span>
          ) : null}
          <span className="helpra-action-menu__label">{item.label}</span>
          {item.shortcut !== undefined ? (
            <kbd className="helpra-action-menu__shortcut">{item.shortcut}</kbd>
          ) : null}
          {item.checked ? (
            <Check aria-hidden="true" className="helpra-action-menu__check" size={14} strokeWidth={2.2} />
          ) : null}
        </button>
      </Fragment>
    );
  }

  return (
    <div
      className={cx("helpra-action-menu", className)}
      data-align={align}
      data-selection-menu={isSelectionTrigger ? "true" : undefined}
      data-variant={variant}
      onBlur={menu.handleRootBlur}
      ref={menu.rootRef}
    >
      {renderTrigger ? renderTrigger(buttonProps) : <button {...buttonProps} />}

      {menu.container ? createPortal(
        <div
          aria-label={menuLabel ?? effectiveTriggerLabel}
          className={cx(
            "helpra-action-menu__popup",
            "helpra-anchored-overlay",
            "helpra-floating-surface",
            `helpra-action-menu__popup--${align}`,
            `helpra-action-menu__popup--${variant}`,
            popupClassName
          )}
          data-helpra-floating-menu="true"
          data-modal-portal={menu.modalOwner}
          data-variant={variant}
          id={menu.menuId}
          onKeyDown={menu.handleMenuKeyDown}
          ref={menu.popupRef}
          role="menu"
        >
          {normalizedSections.map((section, sectionIndex) => (
            <Fragment key={section.id ?? `section-${sectionIndex}`}>
              {sectionIndex > 0 ? <div className="helpra-action-menu__separator" role="separator" /> : null}
              {section.label !== undefined && section.label !== null ? (
                <div className="helpra-action-menu__section-label" role="presentation">
                  {section.label}
                </div>
              ) : null}
              {section.items.map((item, itemIndex) => renderMenuItem(item, itemIndex))}
            </Fragment>
          ))}
        </div>,
        menu.container
      ) : null}
    </div>
  );
}
