import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { ActionMenu } from "../../primitives/menu/action-menu.js";
import type { ActionMenuAlign, ActionMenuSection } from "../../primitives/menu/action-menu.js";
import { cx } from "../../primitives/utils/cx.js";
import { isShellNavIcon, ShellNavIconGraphic } from "../app-shell/shell-navigation.js";
import type { ShellNavIcon } from "../app-shell/shell-navigation.js";

export interface WindowBarTitleMenuProps {
  readonly align?: ActionMenuAlign | undefined;
  readonly className?: string | undefined;
  readonly count?: number | undefined;
  readonly icon?: ShellNavIcon | ReactNode | undefined;
  readonly label: ReactNode;
  readonly menuLabel?: string | undefined;
  readonly portalContainer?: HTMLElement | null | undefined;
  readonly sections: readonly ActionMenuSection[];
  readonly triggerLabel?: string | undefined;
}

/**
 * Shadowless window-bar title menu built atop `ActionMenu` (full Arrow/Home/End/Escape/Tab keyboard navigation).
 * Unlike `WindowBarSliceMenu` (which is a lifted slice selector), the window title trigger stays flat without
 * border or shadow and opens an elevated menu with `var(--action-menu-surface)` and `var(--shadow-overlay)`.
 */
export function WindowBarTitleMenu({
  align = "start",
  className,
  count,
  icon,
  label,
  menuLabel,
  portalContainer,
  sections,
  triggerLabel
}: WindowBarTitleMenuProps) {
  const renderedIcon =
    icon === undefined || icon === null ? null : isShellNavIcon(icon) ? (
      <ShellNavIconGraphic icon={icon} size={16} />
    ) : (
      icon
    );

  const fallbackMenuLabel = menuLabel ?? triggerLabel ?? (typeof label === "string" ? label : undefined);

  return (
    <ActionMenu
      align={align}
      className={cx("helpra-window-title-menu", className)}
      menuLabel={fallbackMenuLabel}
      portalContainer={portalContainer}
      popupClassName="helpra-window-title-menu__popup"
      sections={sections}
      trigger={
        <>
          {renderedIcon !== null ? (
            <span aria-hidden="true" className="helpra-window-title-menu__icon">
              {renderedIcon}
            </span>
          ) : null}
          <span className="helpra-window-title-menu__label">{label}</span>
          {count !== undefined ? <span className="helpra-window-bar__count">{count}</span> : null}
          <ChevronDown
            aria-hidden="true"
            className="helpra-window-title-menu__chevron"
            size={14}
            strokeWidth={2}
          />
        </>
      }
      triggerAppearance="plain"
      triggerClassName="helpra-window-title-menu__trigger"
      triggerLabel={triggerLabel}
      triggerTitle={triggerLabel ?? (typeof label === "string" ? label : undefined)}
    />
  );
}
