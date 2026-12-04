import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

interface HelpraContextMenuEntry {
  readonly disabled?: boolean | undefined;
  readonly disabledReason?: string | null | undefined;
  readonly description?: ReactNode | undefined;
  readonly group?: string | undefined;
  readonly icon?: LucideIcon | undefined;
  readonly id: string;
  readonly label: string;
  readonly shortcut?: string | undefined;
  readonly title?: string | undefined;
}

export interface HelpraContextMenuAction extends HelpraContextMenuEntry {
  readonly type?: "action" | undefined;
  readonly run: () => void;
}

export interface HelpraContextMenuRadio extends HelpraContextMenuEntry {
  readonly type: "radio";
  readonly checked: boolean;
  readonly run: () => void;
}

export interface HelpraContextMenuSubmenu extends HelpraContextMenuEntry {
  readonly type: "submenu";
  readonly items: readonly HelpraContextMenuItem[];
}

export interface HelpraContextMenuSeparator {
  readonly type: "separator";
  readonly id: string;
}

export type HelpraContextMenuItem = HelpraContextMenuAction | HelpraContextMenuRadio |
  HelpraContextMenuSubmenu | HelpraContextMenuSeparator;

export interface HelpraContextMenuRequest {
  readonly actions?: readonly HelpraContextMenuAction[] | undefined;
  readonly items?: readonly HelpraContextMenuItem[] | undefined;
  readonly className?: string | undefined;
  readonly kind?: string | undefined;
  readonly privateTitle?: boolean | undefined;
  readonly title?: string | undefined;
  readonly loadItems?: ((signal: AbortSignal) => Promise<readonly HelpraContextMenuItem[]>) | undefined;
  readonly onLoadError?: ((error: unknown) => void) | undefined;
}
