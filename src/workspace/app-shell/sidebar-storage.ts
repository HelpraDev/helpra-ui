export interface SidebarStorageAdapter {
  readonly getItem: (key: string) => string | null;
  readonly setItem: (key: string, value: string) => void;
}

export function createLocalSidebarStorage(prefix = "helpra"): SidebarStorageAdapter {
  return {
    getItem(key) {
      if (typeof window === "undefined") return null;
      try {
        return window.localStorage.getItem(`${prefix}.${key}`);
      } catch {
        return null;
      }
    },
    setItem(key, value) {
      if (typeof window === "undefined") return;
      try {
        window.localStorage.setItem(`${prefix}.${key}`, value);
      } catch {
        // Ignore quota or storage restriction failures.
      }
    }
  };
}

export function createMemorySidebarStorage(initial: Readonly<Record<string, string>> = {}): SidebarStorageAdapter {
  const store = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    }
  };
}

export const defaultSidebarWidth = 240;
export const minSidebarWidth = 200;
export const maxSidebarWidth = 360;

export function readSidebarCollapsed(storage: SidebarStorageAdapter): boolean {
  return storage.getItem("sidebar.collapsed") === "true";
}

export function writeSidebarCollapsed(storage: SidebarStorageAdapter, collapsed: boolean): void {
  storage.setItem("sidebar.collapsed", collapsed ? "true" : "false");
}

export function readSidebarWidth(storage: SidebarStorageAdapter): number {
  const raw = storage.getItem("sidebar.width");
  if (raw === null) return defaultSidebarWidth;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return defaultSidebarWidth;
  return Math.min(Math.max(parsed, minSidebarWidth), maxSidebarWidth);
}

export function writeSidebarWidth(storage: SidebarStorageAdapter, width: number): void {
  storage.setItem("sidebar.width", String(Math.round(width)));
}
