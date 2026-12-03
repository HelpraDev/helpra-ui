import { forwardRef } from "react";
import type {
  AriaAttributes,
  AriaRole,
  ComponentPropsWithoutRef,
  ComponentPropsWithRef,
  ElementType,
  KeyboardEvent,
  MouseEvent,
  ReactNode,
  Ref
} from "react";
import { cx } from "../utils/cx.js";

export const selectableVariants = ["card", "choice", "block"] as const;
export type SelectableVariant = (typeof selectableVariants)[number];

export const selectableElements = ["button", "div", "article", "li", "label"] as const;
export type SelectableElement = (typeof selectableElements)[number];

export const selectableAriaModes = ["auto", "selected", "checked", "pressed", "current", "none"] as const;
export type SelectableAriaMode = (typeof selectableAriaModes)[number];

export type SelectableNavigationDirection = "previous" | "next" | "first" | "last";

const variantClassNames: Record<SelectableVariant, string> = {
  block: "helpra-selectable-block",
  card: "helpra-selectable-card",
  choice: "helpra-choice-card"
};

const checkedRoles = new Set<AriaRole>(["radio", "menuitemradio", "checkbox", "menuitemcheckbox", "switch"]);
const selectedRoles = new Set<AriaRole>(["option", "tab", "treeitem", "gridcell", "row"]);

interface SelectableOwnProps {
  readonly ariaMode?: SelectableAriaMode | undefined;
  readonly children: ReactNode;
  readonly className?: string | undefined;
  readonly disabled?: boolean | undefined;
  readonly disabledAppearance?: boolean | undefined;
  readonly onNavigate?: ((direction: SelectableNavigationDirection) => void) | undefined;
  readonly onSelect?: (() => void) | undefined;
  readonly selected?: boolean | undefined;
  readonly variant?: SelectableVariant | undefined;
}

export type SelectableProps<TElement extends SelectableElement = "button"> = SelectableOwnProps & {
  readonly as?: TElement | undefined;
} & Omit<ComponentPropsWithoutRef<TElement>, keyof SelectableOwnProps | "as">;

export type SelectableRef<TElement extends SelectableElement = "button"> =
  ComponentPropsWithRef<TElement>["ref"];

function resolveAriaSelection(
  ariaMode: SelectableAriaMode,
  role: AriaRole | undefined,
  selected: boolean
): Pick<AriaAttributes, "aria-checked" | "aria-current" | "aria-pressed" | "aria-selected"> {
  if (ariaMode === "none") return {};
  if (ariaMode === "selected") return { "aria-selected": selected };
  if (ariaMode === "checked") return { "aria-checked": selected };
  if (ariaMode === "pressed") return { "aria-pressed": selected };
  if (ariaMode === "current") return { "aria-current": selected ? "true" : undefined };

  if (role !== undefined) {
    if (checkedRoles.has(role)) return { "aria-checked": selected };
    if (selectedRoles.has(role)) return { "aria-selected": selected };
  }
  return { "aria-pressed": selected };
}

function directionForKey(key: string): SelectableNavigationDirection | null {
  if (key === "ArrowUp" || key === "ArrowLeft") return "previous";
  if (key === "ArrowDown" || key === "ArrowRight") return "next";
  if (key === "Home") return "first";
  if (key === "End") return "last";
  return null;
}

const interactiveDescendantSelector =
  "button, a[href], input, textarea, select, summary, [contenteditable='true'], [contenteditable=''], [role='button'], [role='link'], [role='textbox']";

function isFromInteractiveDescendant(target: EventTarget | null, currentTarget: HTMLElement): boolean {
  if (!(target instanceof Element) || target === currentTarget) {
    return false;
  }
  const match = target.closest(interactiveDescendantSelector);
  return match !== null && match !== currentTarget && currentTarget.contains(match);
}

function SelectableInner(
  {
    ariaMode = "auto",
    as = "button",
    children,
    className,
    disabled = false,
    disabledAppearance = false,
    onClick,
    onKeyDown,
    onNavigate,
    onSelect,
    role,
    selected = false,
    tabIndex,
    variant = "card",
    ...rest
  }: SelectableProps<SelectableElement>,
  ref: Ref<HTMLElement>
) {
  const Component = as as ElementType;
  const isButton = as === "button";
  const isLabel = as === "label";
  const isInteractiveContainer = !isButton && !isLabel && (onSelect !== undefined || onClick !== undefined);
  const effectiveDisabled = disabled || disabledAppearance;
  const ariaSelection = isLabel ? {} : resolveAriaSelection(ariaMode, role, selected);

  function handleClick(event: MouseEvent<HTMLElement>): void {
    if (
      event.target instanceof Element &&
      event.target !== event.currentTarget &&
      isFromInteractiveDescendant(event.target, event.currentTarget)
    ) {
      return;
    }
    if (effectiveDisabled) {
      event.preventDefault();
      return;
    }
    (onClick as ((e: MouseEvent<HTMLElement>) => void) | undefined)?.(event);
    if (!event.defaultPrevented && !isLabel) {
      onSelect?.();
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>): void {
    (onKeyDown as ((e: KeyboardEvent<HTMLElement>) => void) | undefined)?.(event);
    if (event.defaultPrevented || effectiveDisabled) {
      return;
    }

    if (isFromInteractiveDescendant(event.target, event.currentTarget)) {
      return;
    }

    const direction = directionForKey(event.key);
    if (direction !== null && onNavigate !== undefined) {
      event.preventDefault();
      onNavigate(direction);
      return;
    }

    if (
      isInteractiveContainer &&
      event.target === event.currentTarget &&
      (event.key === "Enter" || event.key === " ")
    ) {
      event.preventDefault();
      if (onClick !== undefined) {
        event.currentTarget.click();
      } else {
        onSelect?.();
      }
    }
  }

  const elementProps: Record<string, unknown> = {
    ...rest,
    ...ariaSelection,
    className: cx(
      "helpra-selectable",
      variantClassNames[variant],
      selected && "is-selected",
      effectiveDisabled && "is-disabled",
      className
    ),
    "data-disabled": effectiveDisabled ? "" : undefined,
    "data-selected": selected ? "true" : undefined,
    onClick: handleClick,
    onKeyDown: handleKeyDown,
    ref,
    role: role ?? (isInteractiveContainer ? "button" : undefined)
  };

  if (tabIndex !== undefined) {
    elementProps["tabIndex"] = tabIndex;
  }

  if (isButton) {
    elementProps["disabled"] = disabled;
    elementProps["type"] = (rest as { readonly type?: string }).type ?? "button";
  } else if (!isLabel) {
    if (effectiveDisabled) {
      elementProps["aria-disabled"] = "true";
    }
    if (tabIndex === undefined && isInteractiveContainer && !effectiveDisabled) {
      elementProps["tabIndex"] = 0;
    }
  }

  return <Component {...elementProps}>{children}</Component>;
}

/**
 * Polymorphic selection surface (`button | div | article | li | label`) with
 * zero selection border at rest, warm copper glass fill (`--selectable-selected-bg`),
 * and keyboard `:focus-visible` ring.
 */
export const Selectable = forwardRef(SelectableInner) as <TElement extends SelectableElement = "button">(
  props: SelectableProps<TElement> & { readonly ref?: SelectableRef<TElement> | undefined }
) => ReactNode;
