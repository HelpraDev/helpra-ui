import {
  Activity,
  BarChart3,
  BookOpen,
  Bot,
  Building2,
  CreditCard,
  FileText,
  FolderKanban,
  HelpCircle,
  Home,
  Inbox,
  Layers,
  MessageSquare,
  MessagesSquare,
  Plug,
  Settings,
  Shield,
  Sparkles,
  User,
  Users
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useHelpraContextMenu } from "../../primitives/menu/index.js";
import type { HelpraContextMenuAction } from "../../primitives/menu/index.js";
import { cx } from "../../primitives/utils/cx.js";

export type ShellNavIcon =
  | "activity"
  | "analytics"
  | "assistant"
  | "billing"
  | "chats"
  | "clients"
  | "docs"
  | "help"
  | "home"
  | "inbox"
  | "integrations"
  | "knowledge"
  | "layers"
  | "members"
  | "notes"
  | "organization"
  | "profile"
  | "projects"
  | "security"
  | "settings"
  | "tickets";

export interface ShellNavItem {
  readonly badge?: ReactNode | undefined;
  readonly contextActions?: readonly HelpraContextMenuAction[] | undefined;
  readonly href?: string | undefined;
  readonly icon: ShellNavIcon;
  readonly id: string;
  readonly label: string;
  readonly mark?: "unread" | undefined;
}

export interface ShellNavSection {
  readonly id: string;
  readonly items: readonly ShellNavItem[];
  readonly label?: string | undefined;
}

export type ShellNavigationSource =
  | { readonly navItems: readonly ShellNavItem[]; readonly navSections?: undefined }
  | { readonly navItems?: undefined; readonly navSections: readonly ShellNavSection[] };

const lucideIcons: Record<Exclude<ShellNavIcon, "notes" | "tickets">, LucideIcon> = {
  activity: Activity,
  analytics: BarChart3,
  assistant: Sparkles,
  billing: CreditCard,
  chats: MessagesSquare,
  clients: Users,
  docs: FileText,
  help: HelpCircle,
  home: Home,
  inbox: Inbox,
  integrations: Plug,
  knowledge: BookOpen,
  layers: Layers,
  members: Users,
  organization: Building2,
  profile: User,
  projects: FolderKanban,
  security: Shield,
  settings: Settings
};

const shellNavIconSet = new Set<string>(["notes", "tickets", ...Object.keys(lucideIcons)]);

export function isShellNavIcon(value: unknown): value is ShellNavIcon {
  return typeof value === "string" && shellNavIconSet.has(value);
}

/**
 * Canonical inline SVG sheet-with-pencil icon for Notes/Tickets,
 * avoiding fragile CSS `mask: url(...)` overrides.
 */
function NotesSheetIcon({ size = 18, strokeWidth = 1.9 }: { readonly size?: number; readonly strokeWidth?: number }) {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height={size}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={strokeWidth}
      viewBox="0 0 24 24"
      width={size}
    >
      <path d="M12 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h5m4 0h4a2 2 0 0 0 2-2v-6" />
      <path d="m12 10 7.5-7.5a2.1 2.1 0 0 1 3 3L15 13l-4 1 1-4Z" />
      <path d="m17.5 4.5 3 3" />
    </svg>
  );
}

export interface ShellNavIconGraphicProps {
  readonly icon: ShellNavIcon;
  readonly size?: number | undefined;
  readonly strokeWidth?: number | undefined;
}

export function ShellNavIconGraphic({ icon, size = 18, strokeWidth = 1.9 }: ShellNavIconGraphicProps) {
  if (icon === "notes" || icon === "tickets") {
    return <NotesSheetIcon size={size} strokeWidth={strokeWidth} />;
  }
  const Icon = lucideIcons[icon] ?? Bot;
  return <Icon aria-hidden="true" size={size} strokeWidth={strokeWidth} />;
}

export function shellNavigationSections(source: ShellNavigationSource): readonly ShellNavSection[] {
  if (source.navSections !== undefined) {
    return source.navSections;
  }
  return [{ id: "main", items: source.navItems }];
}

export interface ShellNavControlProps {
  readonly isActive: boolean;
  readonly item: ShellNavItem;
  readonly onSelect: (itemId: string) => void;
}

export function ShellNavControl({ isActive, item, onSelect }: ShellNavControlProps) {
  const openContextMenu = useHelpraContextMenu();
  const accessibleLabel =
    typeof item.badge === "string" || typeof item.badge === "number"
      ? `${item.label}: ${item.badge}`
      : item.mark === "unread"
        ? `${item.label}: есть непрочитанные`
        : item.label;

  return (
    <button
      aria-current={isActive ? "page" : undefined}
      aria-label={accessibleLabel}
      className={cx("helpra-nav__item", isActive && "is-active")}
      onClick={() => onSelect(item.id)}
      onContextMenu={(event) => {
        if (!item.contextActions?.length) return;
        openContextMenu(event, {
          actions: [
            { id: "open", label: "Открыть", run: () => onSelect(item.id) },
            ...item.contextActions
          ],
          kind: "Раздел",
          title: item.label
        });
      }}
      title={item.label}
      type="button"
    >
      <span className="helpra-nav__icon">
        <ShellNavIconGraphic icon={item.icon} />
      </span>
      <span className="helpra-nav__label">{item.label}</span>
      {item.badge !== undefined && item.badge !== null ? (
        <span className="helpra-nav__badge">{item.badge}</span>
      ) : item.mark === "unread" ? (
        <i aria-hidden="true" className="helpra-nav__dot" />
      ) : null}
    </button>
  );
}

export { MessageSquare };
