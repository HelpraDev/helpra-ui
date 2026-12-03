import { useId, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { cx } from "../utils/cx.js";
import { useSlidingSelection } from "./use-sliding-selection.js";

export { useSegmentedSelection, useSlidingSelection } from "./use-sliding-selection.js";

export interface TabItem {
  readonly badge?: ReactNode | undefined;
  readonly content?: ReactNode | undefined;
  readonly disabled?: boolean | undefined;
  readonly id: string;
  readonly label: ReactNode;
}

export interface TabsProps {
  readonly activeTabId?: string | undefined;
  readonly className?: string | undefined;
  readonly defaultActiveTabId?: string | undefined;
  readonly items: readonly TabItem[];
  readonly label: string;
  readonly onTabChange?: ((tabId: string) => void) | undefined;
}

export function Tabs({
  activeTabId,
  className,
  defaultActiveTabId,
  items,
  label,
  onTabChange
}: TabsProps) {
  const baseId = useId();
  const listRef = useRef<HTMLDivElement | null>(null);
  const firstEnabledId = items.find((item) => !item.disabled)?.id ?? items[0]?.id ?? "";
  const [uncontrolledId, setUncontrolledId] = useState(defaultActiveTabId ?? firstEnabledId);
  const requestedId = activeTabId ?? uncontrolledId;

  const requestedItem = items.find((item) => item.id === requestedId);
  const currentId =
    requestedItem !== undefined && !requestedItem.disabled ? requestedItem.id : firstEnabledId;

  useSlidingSelection(listRef, currentId, ".helpra-tabs__tab.is-active");

  function selectTab(nextId: string): void {
    const target = items.find((item) => item.id === nextId);
    if (target === undefined || target.disabled) return;
    if (activeTabId === undefined) {
      setUncontrolledId(nextId);
    }
    onTabChange?.(nextId);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, currentIndex: number): void {
    if (
      event.key !== "ArrowRight" &&
      event.key !== "ArrowLeft" &&
      event.key !== "Home" &&
      event.key !== "End"
    ) {
      return;
    }

    const enabledIndices = items
      .map((item, idx) => (item.disabled ? -1 : idx))
      .filter((idx) => idx >= 0);
    if (enabledIndices.length === 0) return;

    event.preventDefault();
    const pos = enabledIndices.indexOf(currentIndex);
    let nextIndex = enabledIndices[0] ?? 0;

    if (event.key === "Home") {
      nextIndex = enabledIndices[0] ?? 0;
    } else if (event.key === "End") {
      nextIndex = enabledIndices[enabledIndices.length - 1] ?? 0;
    } else if (event.key === "ArrowRight") {
      nextIndex = enabledIndices[(pos + 1) % enabledIndices.length] ?? 0;
    } else if (event.key === "ArrowLeft") {
      nextIndex = enabledIndices[(pos - 1 + enabledIndices.length) % enabledIndices.length] ?? 0;
    }

    const nextItem = items[nextIndex];
    if (nextItem === undefined) return;
    selectTab(nextItem.id);
    const nextButton = listRef.current?.querySelector<HTMLButtonElement>(
      `#${CSS.escape(`${baseId}-tab-${nextItem.id}`)}`
    );
    nextButton?.focus();
  }

  return (
    <div className={cx("helpra-tabs", className)}>
      <div aria-label={label} className="helpra-tabs__list" ref={listRef} role="tablist">
        {items.map((item, index) => {
          const isActive = item.id === currentId && !item.disabled;
          const tabId = `${baseId}-tab-${item.id}`;
          const panelId = `${baseId}-panel-${item.id}`;
          return (
            <button
              aria-controls={item.content !== undefined ? panelId : undefined}
              aria-selected={isActive}
              className={cx("helpra-tabs__tab", isActive && "is-active")}
              disabled={item.disabled}
              id={tabId}
              key={item.id}
              onClick={() => selectTab(item.id)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              role="tab"
              tabIndex={isActive ? 0 : -1}
              type="button"
            >
              <span>{item.label}</span>
              {item.badge !== undefined && item.badge !== null ? (
                <span className="helpra-tabs__badge">{item.badge}</span>
              ) : null}
            </button>
          );
        })}
      </div>
      {items.map((item) => {
        if (item.content === undefined) return null;
        const isActive = item.id === currentId && !item.disabled;
        return (
          <div
            aria-labelledby={`${baseId}-tab-${item.id}`}
            className="helpra-tabs__panel"
            hidden={!isActive}
            id={`${baseId}-panel-${item.id}`}
            key={item.id}
            role="tabpanel"
            tabIndex={isActive ? 0 : -1}
          >
            {item.content}
          </div>
        );
      })}
    </div>
  );
}
