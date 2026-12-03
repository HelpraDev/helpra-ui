import { ChevronRight, Menu, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { HelpraContextMenuProvider } from "../../primitives/menu/index.js";
import type { HelpraContextMenuAction } from "../../primitives/menu/index.js";
import { CabinetStageContext, useCabinetMotion } from "../../primitives/utils/cabinet-motion.js";
import { cx } from "../../primitives/utils/cx.js";
import { useHelpraLabels } from "../../primitives/utils/labels.js";
import { useOverflowEdges } from "../../primitives/utils/use-overflow-edges.js";
import type { HelpraTheme } from "../../tokens/index.js";
import { useShellSidebarResize } from "./panel-resizer.js";
import { ShellNavIconGraphic, shellNavigationSections } from "./shell-navigation.js";
import type { ShellNavIcon, ShellNavigationSource } from "./shell-navigation.js";
import { ShellSidebar } from "./shell-sidebar.js";
import type { SidebarBackAction } from "./shell-sidebar.js";
import {
  createLocalSidebarStorage,
  defaultSidebarWidth,
  maxSidebarWidth,
  minSidebarWidth,
  readSidebarCollapsed,
  readSidebarWidth,
  writeSidebarCollapsed,
  writeSidebarWidth
} from "./sidebar-storage.js";
import type { SidebarStorageAdapter } from "./sidebar-storage.js";

export type { SidebarBackAction };

export type ShellLeftPanelState = "open" | "closed";
export type ShellRightPanelState = "closed" | "canvas" | "floating";

export interface AppShellBaseProps {
  readonly activeItemId: string;
  readonly actionsOnlyHeading?: ReactNode | undefined;
  readonly actionsOnlyTitle?: string | undefined;
  readonly children: ReactNode;
  readonly className?: string | undefined;
  readonly eyebrow?: string | undefined;
  readonly leftPanel?: ShellLeftPanelState | undefined;
  readonly mobileBarActions?: ReactNode | undefined;
  readonly mobileNavigation?: "rail" | "drawer" | "stack" | undefined;
  readonly navigationLabel?: string | undefined;
  readonly onNavItemSelect: (itemId: string) => void;
  readonly onThemeToggle?: (() => void) | undefined;
  readonly pageContextActions?: (() => readonly HelpraContextMenuAction[]) | undefined;
  readonly profileActions?: ReactNode | undefined;
  readonly profileAvatarLabel?: string | undefined;
  readonly profileCaption: string;
  readonly profileName: string;
  readonly rightPanel?: ShellRightPanelState | undefined;
  readonly rightPanelContent?: ReactNode | undefined;
  readonly rightPanelWidth?: number | undefined;
  readonly showStageTopbar?: boolean | undefined;
  readonly sidebarBackAction?: SidebarBackAction | undefined;
  readonly sidebarBrand?: ReactNode | undefined;
  readonly sidebarCollapsible?: boolean | undefined;
  readonly sidebarContent?: ReactNode | undefined;
  readonly sidebarHidden?: boolean | undefined;
  /** Injected persistence adapter for sidebar width & collapse state (avoids colliding raw localStorage). */
  readonly sidebarStorage?: SidebarStorageAdapter | undefined;
  readonly stageTopbarVariant?: "default" | "actions-only" | undefined;
  readonly stageVariant?: "default" | "immersive" | undefined;
  readonly subtitle?: string | null | undefined;
  readonly theme?: HelpraTheme | undefined;
  readonly themeToggleLabel?: string | undefined;
  readonly title: string;
  readonly titleIcon?: ShellNavIcon | undefined;
  readonly titleTrail?: { readonly label: string; readonly onBack: () => void } | undefined;
  readonly topbarActions?: ReactNode | undefined;
}

export type AppShellProps = AppShellBaseProps & ShellNavigationSource;

/**
 * Pure presentational Helpra application shell with resizable/collapsible sidebar,
 * automatic desktop stage corner rounding from visible dark panels, optional canvas/floating
 * right panel, injected storage adapter, and responsive mobile navigation.
 */
export function AppShell(props: AppShellProps) {
  const {
    activeItemId,
    actionsOnlyHeading,
    actionsOnlyTitle,
    children,
    className,
    eyebrow,
    leftPanel = "open",
    mobileBarActions,
    mobileNavigation = "rail",
    navigationLabel,
    onNavItemSelect,
    onThemeToggle,
    pageContextActions,
    profileActions,
    profileAvatarLabel,
    profileCaption,
    profileName,
    rightPanel = "closed",
    rightPanelContent,
    rightPanelWidth = 320,
    showStageTopbar = true,
    sidebarBackAction,
    sidebarBrand,
    sidebarCollapsible = true,
    sidebarContent,
    sidebarHidden = false,
    sidebarStorage,
    stageTopbarVariant = "default",
    stageVariant = "default",
    subtitle,
    theme = "light",
    themeToggleLabel,
    title,
    titleIcon,
    titleTrail,
    topbarActions
  } = props;

  const labels = useHelpraLabels();
  const motion = useCabinetMotion();
  const defaultStorage = useMemo(() => createLocalSidebarStorage("helpra"), []);
  const storage = sidebarStorage ?? defaultStorage;

  const [collapsed, setCollapsed] = useState<boolean>(() => readSidebarCollapsed(storage));
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => readSidebarWidth(storage));
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const stageBodyRef = useRef<HTMLDivElement | null>(null);

  useOverflowEdges(stageBodyRef, stageVariant !== "immersive");

  const sections = useMemo(() => shellNavigationSections(props), [props]);
  const activeItem = useMemo(
    () => sections.flatMap((section) => section.items).find((item) => item.id === activeItemId),
    [activeItemId, sections]
  );

  const resolvedLeftPanel: ShellLeftPanelState =
    sidebarHidden === true || leftPanel === "closed" ? "closed" : "open";
  const resolvedRightPanel: ShellRightPanelState =
    rightPanel === "canvas" || rightPanel === "floating" ? rightPanel : "closed";

  const { isResizing, resizeProps } = useShellSidebarResize({
    defaultWidth: defaultSidebarWidth,
    disabled: collapsed || resolvedLeftPanel === "closed",
    maxWidth: maxSidebarWidth,
    minWidth: minSidebarWidth,
    onChange: setSidebarWidth,
    onCommit: (nextWidth) => writeSidebarWidth(storage, nextWidth),
    width: sidebarWidth
  });

  function toggleCollapsed(): void {
    const next = !collapsed;
    setCollapsed(next);
    writeSidebarCollapsed(storage, next);
  }

  function handleSelect(itemId: string): void {
    setMobileMenuOpen(false);
    onNavItemSelect(itemId);
  }

  const resolvedTitleIcon = titleIcon ?? activeItem?.icon;
  const effectiveNavLabel = navigationLabel ?? labels.navigation;
  const shellStyle = {
    "--helpra-right-panel-width": `${rightPanelWidth}px`,
    "--helpra-sidebar-width": collapsed ? "68px" : `${sidebarWidth}px`
  } as CSSProperties;

  const shell = (
    <div
      className={cx(
        "helpra-shell",
        collapsed && "is-collapsed",
        mobileMenuOpen && "is-mobile-menu-open",
        isResizing && "is-resizing",
        className
      )}
      data-left-panel={resolvedLeftPanel}
      data-mobile-navigation={mobileNavigation}
      data-right-panel={resolvedRightPanel}
      data-stage-variant={stageVariant}
      style={shellStyle}
    >
      <div className="helpra-mobile-bar">
        {resolvedLeftPanel === "open" ? (
          <button
            aria-expanded={mobileMenuOpen}
            aria-label={effectiveNavLabel}
            className="helpra-mobile-bar__menu"
            onClick={() => setMobileMenuOpen((open) => !open)}
            type="button"
          >
            {mobileMenuOpen ? (
              <X aria-hidden="true" size={18} strokeWidth={2} />
            ) : (
              <Menu aria-hidden="true" size={18} strokeWidth={2} />
            )}
          </button>
        ) : null}
        <span className="helpra-mobile-bar__title">{title}</span>
        {mobileBarActions ? <div className="helpra-mobile-bar__actions">{mobileBarActions}</div> : null}
      </div>

      {resolvedLeftPanel === "open" ? (
        <ShellSidebar
          activeItemId={activeItemId}
          collapsed={collapsed}
          effectiveNavLabel={effectiveNavLabel}
          isResizing={isResizing}
          onNavSelect={handleSelect}
          onThemeToggle={onThemeToggle}
          onToggleCollapsed={toggleCollapsed}
          profileActions={profileActions}
          profileAvatarLabel={profileAvatarLabel}
          profileCaption={profileCaption}
          profileName={profileName}
          resizeProps={resizeProps}
          sections={sections}
          sidebarBackAction={sidebarBackAction}
          sidebarBrand={sidebarBrand}
          sidebarCollapsible={sidebarCollapsible}
          sidebarContent={sidebarContent}
          sidebarWidth={sidebarWidth}
          theme={theme}
          themeToggleLabel={themeToggleLabel}
        />
      ) : null}

      <main className="helpra-stage">
        {stageVariant !== "immersive" && showStageTopbar ? (
          <header
            className={cx(
              "helpra-stage__topbar",
              stageTopbarVariant === "actions-only" && "helpra-stage__topbar--actions-only"
            )}
          >
            {stageTopbarVariant === "actions-only" ? (
              actionsOnlyHeading ?? (
                actionsOnlyTitle ? <h1 className="helpra-visually-hidden">{actionsOnlyTitle}</h1> : null
              )
            ) : (
              <div className="helpra-stage__title-group">
                {eyebrow ? <span className="helpra-stage__eyebrow">{eyebrow}</span> : null}
                <div className="helpra-stage__title-row">
                  {resolvedTitleIcon ? (
                    <span className="helpra-stage__title-icon">
                      <ShellNavIconGraphic icon={resolvedTitleIcon} size={16} />
                    </span>
                  ) : null}
                  {titleTrail === undefined ? (
                    <h1 className="helpra-stage__title">{title}</h1>
                  ) : (
                    <>
                      <button
                        className="helpra-stage__crumb-back"
                        onClick={titleTrail.onBack}
                        type="button"
                      >
                        {title}
                      </button>
                      <ChevronRight aria-hidden="true" className="helpra-stage__crumb-sep" size={14} strokeWidth={1.9} />
                      <h1 className="helpra-stage__title">{titleTrail.label}</h1>
                    </>
                  )}
                </div>
              </div>
            )}
            {topbarActions !== undefined && topbarActions !== null ? (
              <div className="helpra-stage__actions">{topbarActions}</div>
            ) : null}
          </header>
        ) : null}

        {stageVariant !== "immersive" &&
        showStageTopbar &&
        stageTopbarVariant !== "actions-only" &&
        subtitle ? (
          <p className="helpra-stage__subtitle">{subtitle}</p>
        ) : null}

        <div
          className={cx("helpra-stage__body", stageVariant !== "immersive" && "helpra-scroll-edges")}
          ref={stageBodyRef}
        >
          <CabinetStageContext.Provider value={motion !== null}>{children}</CabinetStageContext.Provider>
        </div>

        {resolvedRightPanel === "floating" ? (
          <aside className="helpra-right-panel" data-surface="floating">
            {rightPanelContent}
          </aside>
        ) : null}
      </main>

      {resolvedRightPanel === "canvas" ? (
        <aside className="helpra-right-panel" data-surface="canvas">
          {rightPanelContent}
        </aside>
      ) : null}
    </div>
  );

  return (
    <HelpraContextMenuProvider pageActions={pageContextActions}>
      {shell}
    </HelpraContextMenuProvider>
  );
}
