export const helpraThemes = ["light", "dark"] as const;
export type HelpraTheme = (typeof helpraThemes)[number];

export const helpraTokenNames = {
  surface: {
    bg: "--bg",
    pageBg: "--page-bg",
    panel: "--panel",
    window: "--window",
    panelStrong: "--panel-strong",
    cardBg: "--card-bg",
    cardIn: "--card-in",
    composerAttachmentBg: "--composer-attachment-bg",
    fieldBg: "--field-bg",
    floatBg: "--float-bg",
    headerBg: "--header-bg",
    overlayBg: "--overlay-bg",
    paper: "--paper",
    divider: "--surface-divider"
  },
  ink: {
    base: "--ink",
    muted: "--text-muted",
    copper: "--text-copper",
    error: "--text-error",
    success: "--text-success",
    notice: "--notice-ink",
    client: "--client-ink",
    feedQuiet: "--feed-quiet",
    hwGreen: "--hw-green"
  },
  action: {
    primaryBg: "--works-primary-bg",
    primaryInk: "--works-primary-ink",
    secondaryBg: "--button-secondary-bg",
    dangerBg: "--danger-button-bg",
    dangerInk: "--danger-button-ink",
    focusRing: "--focus-ring",
    fieldFocusRing: "--field-focus-ring",
    copper: "--copper",
    accentSoft: "--accent-soft",
    hoverVeil: "--hover-veil"
  },
  selectable: {
    selectedBg: "--selectable-selected-bg",
    hoverBg: "--selectable-hover-bg",
    focusRing: "--selectable-focus-ring",
    indicatorAccent: "--selectable-indicator-accent"
  },
  badge: {
    neutralBg: "--badge-neutral-bg",
    neutralInk: "--badge-neutral-ink",
    accentBg: "--badge-accent-bg",
    accentInk: "--badge-accent-ink",
    infoBg: "--badge-info-bg",
    infoInk: "--badge-info-ink",
    successBg: "--badge-success-bg",
    successInk: "--badge-success-ink",
    warningBg: "--badge-warning-bg",
    warningInk: "--badge-warning-ink",
    dangerBg: "--badge-danger-bg",
    dangerInk: "--badge-danger-ink"
  },
  diff: {
    delBg: "--diff-del-bg",
    delInk: "--diff-del-ink",
    addBg: "--diff-add-bg",
    addInk: "--diff-add-ink",
    markBg: "--diff-mark-bg"
  },
  radius: {
    window: "--radius-window",
    composer: "--radius-composer",
    card: "--radius-card",
    control: "--radius-control",
    tab: "--radius-tab",
    detail: "--radius-detail",
    pill: "--radius-pill",
    tail: "--radius-tail",
    menu: "--radius-menu"
  },
  gap: {
    small: "--gap-sm",
    medium: "--gap-md",
    large: "--gap-lg"
  },
  shadow: {
    lift: "--shadow-lift",
    tight: "--shadow-tight",
    panelEdge: "--shadow-panel-edge",
    float: "--shadow-float",
    overlay: "--shadow-overlay",
    modal: "--shadow-modal",
    fab: "--shadow-fab"
  },
  motion: {
    fast: "--motion-fast",
    base: "--motion-base",
    slow: "--motion-slow",
    fastDuration: "--motion-fast-duration",
    baseDuration: "--motion-base-duration",
    slowDuration: "--motion-slow-duration",
    ease: "--motion-ease"
  }
} as const;

export function cssVar(tokenName: `--${string}`, fallback?: string): string {
  return fallback !== undefined ? `var(${tokenName}, ${fallback})` : `var(${tokenName})`;
}

export function applyHelpraTheme(
  theme: HelpraTheme,
  target: HTMLElement | null = typeof document !== "undefined" ? document.documentElement : null
): void {
  if (target === null) {
    return;
  }
  target.dataset["theme"] = theme;
}

export function readHelpraTheme(
  target: HTMLElement | null = typeof document !== "undefined" ? document.documentElement : null
): HelpraTheme {
  if (target === null) {
    return "light";
  }
  return target.dataset["theme"] === "dark" ? "dark" : "light";
}
