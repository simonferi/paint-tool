import { useCallback, useEffect, useSyncExternalStore } from "react";

export const themePreferences = ["light", "dark", "system"] as const;
export type ThemePreference = (typeof themePreferences)[number];
export type Theme = "light" | "dark";

export const themeStorageKey = "paint-tool-theme";

/** Browser toolbar colour per theme; equal to the `frame` token of that theme. */
export const themeFrameColors: Record<Theme, string> = {
  light: "#1f3d3a",
  dark: "#0d1312",
};

const systemDarkQuery = "(prefers-color-scheme: dark)";

type PreferenceStorage = Pick<Storage, "getItem" | "setItem">;

export function resolveTheme(preference: ThemePreference, systemPrefersDark: boolean): Theme {
  if (preference === "system") return systemPrefersDark ? "dark" : "light";
  return preference;
}

export function parseThemePreference(value: unknown): ThemePreference {
  return themePreferences.includes(value as ThemePreference) ? value as ThemePreference : "system";
}

function deviceStorage(): PreferenceStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readThemePreference(storage: PreferenceStorage | null = deviceStorage()): ThemePreference {
  try {
    return parseThemePreference(storage?.getItem(themeStorageKey));
  } catch {
    return "system";
  }
}

export function writeThemePreference(
  preference: ThemePreference,
  storage: PreferenceStorage | null = deviceStorage(),
): void {
  try {
    storage?.setItem(themeStorageKey, preference);
  } catch {
    // The choice still applies for this visit; it is just not remembered.
  }
}

export function applyTheme(theme: Theme, root: HTMLElement = document.documentElement): void {
  root.dataset.theme = theme;
  root.ownerDocument
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", themeFrameColors[theme]);
}

let preference: ThemePreference | null = null;
const listeners = new Set<() => void>();

function currentPreference(): ThemePreference {
  preference ??= readThemePreference();
  return preference;
}

function subscribeToPreference(listener: () => void): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== themeStorageKey) return;
    preference = parseThemePreference(event.newValue);
    listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function subscribeToSystem(listener: () => void): () => void {
  const media = window.matchMedia(systemDarkQuery);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

function systemPrefersDark(): boolean {
  return window.matchMedia(systemDarkQuery).matches;
}

/**
 * The appearance choice of this device and the theme it resolves to. The
 * theme follows the device setting live while the choice is "system".
 */
export function useThemePreference(): {
  preference: ThemePreference;
  theme: Theme;
  setPreference: (next: ThemePreference) => void;
} {
  const selected = useSyncExternalStore(subscribeToPreference, currentPreference);
  const prefersDark = useSyncExternalStore(subscribeToSystem, systemPrefersDark);
  const theme = resolveTheme(selected, prefersDark);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const setPreference = useCallback((next: ThemePreference) => {
    preference = next;
    writeThemePreference(next);
    listeners.forEach((listener) => listener());
  }, []);

  return { preference: selected, theme, setPreference };
}
