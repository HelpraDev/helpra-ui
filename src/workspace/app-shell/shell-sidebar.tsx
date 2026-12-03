import { ChevronLeft, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import type { ReactNode } from "react";
import type { HelpraTheme } from "../../tokens/index.js";
import { HelpraLogo } from "../brand/logo.js";
import { ProfileAvatar } from "../brand/profile-avatar.js";
import { PanelResizeHandle } from "./panel-resizer.js";
import type { PanelResizeHandlers } from "./panel-resizer.js";
import { ShellNavControl } from "./shell-navigation.js";
import type { ShellNavSection } from "./shell-navigation.js";
import { maxSidebarWidth, minSidebarWidth } from "./sidebar-storage.js";
import { ThemeToggleButton } from "./theme-toggle-button.js";

export interface SidebarBackAction {
  readonly label: string;
  readonly onSelect: () => void;
}

export interface ShellSidebarProps {
  readonly activeItemId: string;
  readonly collapsed: boolean;
  readonly effectiveNavLabel: string;
  readonly isResizing: boolean;
  readonly onNavSelect: (itemId: string) => void;
  readonly onThemeToggle?: (() => void) | undefined;
  readonly onToggleCollapsed: () => void;
  readonly profileActions?: ReactNode | undefined;
  readonly profileAvatarLabel?: string | undefined;
  readonly profileCaption: string;
  readonly profileName: string;
  readonly resizeProps: PanelResizeHandlers;
  readonly sections: readonly ShellNavSection[];
  readonly sidebarBackAction?: SidebarBackAction | undefined;
  readonly sidebarBrand?: ReactNode | undefined;
  readonly sidebarCollapsible: boolean;
  readonly sidebarContent?: ReactNode | undefined;
  readonly sidebarWidth: number;
  readonly theme: HelpraTheme;
  readonly themeToggleLabel?: string | undefined;
}

export function ShellSidebar({
  activeItemId,
  collapsed,
  effectiveNavLabel,
  isResizing,
  onNavSelect,
  onThemeToggle,
  onToggleCollapsed,
  profileActions,
  profileAvatarLabel,
  profileCaption,
  profileName,
  resizeProps,
  sections,
  sidebarBackAction,
  sidebarBrand,
  sidebarCollapsible,
  sidebarContent,
  sidebarWidth,
  theme,
  themeToggleLabel
}: ShellSidebarProps) {
  return (
    <aside className="helpra-sidebar">
      <div className="helpra-sidebar__head">
        {sidebarBackAction ? (
          <button
            className="helpra-sidebar__back"
            onClick={sidebarBackAction.onSelect}
            type="button"
          >
            <ChevronLeft aria-hidden="true" size={16} strokeWidth={2} />
            <span>{sidebarBackAction.label}</span>
          </button>
        ) : (
          <div className="helpra-sidebar__brand">
            {sidebarBrand ?? <HelpraLogo compact={collapsed} />}
          </div>
        )}
        {sidebarCollapsible ? (
          <button
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Развернуть боковую панель" : "Свернуть боковую панель"}
            className="helpra-sidebar__collapse"
            onClick={onToggleCollapsed}
            type="button"
          >
            {collapsed ? (
              <PanelLeftOpen aria-hidden="true" size={16} strokeWidth={1.9} />
            ) : (
              <PanelLeftClose aria-hidden="true" size={16} strokeWidth={1.9} />
            )}
          </button>
        ) : null}
      </div>

      <nav aria-label={effectiveNavLabel} className="helpra-nav">
        {sections.map((section) => (
          <div className="helpra-nav__section" key={section.id}>
            {section.label && !collapsed ? (
              <div className="helpra-nav__section-label">{section.label}</div>
            ) : null}
            <div className="helpra-nav__items">
              {section.items.map((item) => (
                <ShellNavControl
                  isActive={item.id === activeItemId}
                  item={item}
                  key={item.id}
                  onSelect={onNavSelect}
                />
              ))}
            </div>
          </div>
        ))}
      </nav>

      {sidebarContent !== undefined && sidebarContent !== null ? (
        <div className="helpra-sidebar__extra">{sidebarContent}</div>
      ) : null}

      <div className="helpra-profile">
        <ProfileAvatar label={profileAvatarLabel ?? profileName} size="sm" />
        {!collapsed ? (
          <div className="helpra-profile__meta">
            <strong className="helpra-profile__name">{profileName}</strong>
            <span className="helpra-profile__caption">{profileCaption}</span>
          </div>
        ) : null}
        <div className="helpra-profile__actions">
          {profileActions}
          {onThemeToggle ? (
            <ThemeToggleButton label={themeToggleLabel} onClick={onThemeToggle} theme={theme} />
          ) : null}
        </div>
      </div>

      <PanelResizeHandle
        disabled={collapsed}
        isResizing={isResizing}
        label="Изменить ширину боковой панели"
        max={maxSidebarWidth}
        min={minSidebarWidth}
        orientation="vertical"
        resizeProps={resizeProps}
        value={sidebarWidth}
      />
    </aside>
  );
}
