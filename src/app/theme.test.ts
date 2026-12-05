import { describe, expect, it } from "vitest";
import indexHtml from "../../index.html?raw";
import stylesheet from "../styles.css?raw";
import {
  applyTheme,
  readThemePreference,
  resolveTheme,
  themeFrameColors,
  themeStorageKey,
  writeThemePreference,
  type Theme,
  type ThemePreference,
} from "./theme";

const cases: Array<[ThemePreference, boolean, Theme]> = [
  ["light", false, "light"],
  ["light", true, "light"],
  ["dark", false, "dark"],
  ["dark", true, "dark"],
  ["system", false, "light"],
  ["system", true, "dark"],
];

function storageWith(value: string | null) {
  return { getItem: () => value, setItem: () => undefined };
}

const throwingStorage = {
  getItem: () => {
    throw new Error("storage is blocked");
  },
  setItem: () => {
    throw new Error("storage is blocked");
  },
};

describe("resolveTheme", () => {
  it.each(cases)("resolves %s with a dark device = %s to %s", (preference, systemPrefersDark, theme) => {
    expect(resolveTheme(preference, systemPrefersDark)).toBe(theme);
  });
});

describe("theme preference storage", () => {
  it("reads a stored choice", () => {
    expect(readThemePreference(storageWith("dark"))).toBe("dark");
    expect(readThemePreference(storageWith("light"))).toBe("light");
  });

  it("falls back to system when nothing is stored", () => {
    expect(readThemePreference(storageWith(null))).toBe("system");
    expect(readThemePreference(null)).toBe("system");
  });

  it("falls back to system when the stored value is invalid", () => {
    expect(readThemePreference(storageWith("sepia"))).toBe("system");
  });

  it("falls back to system when reading throws", () => {
    expect(readThemePreference(throwingStorage)).toBe("system");
  });

  it("writes the choice under the theme key", () => {
    const written: Array<[string, string]> = [];
    writeThemePreference("dark", { getItem: () => null, setItem: (key, value) => written.push([key, value]) });
    expect(written).toEqual([[themeStorageKey, "dark"]]);
  });

  it("does not fail when writing throws", () => {
    expect(() => writeThemePreference("dark", throwingStorage)).not.toThrow();
  });
});

describe("applyTheme", () => {
  it("sets the theme attribute and the toolbar colour", () => {
    const page = document.implementation.createHTMLDocument();
    page.head.innerHTML = '<meta name="theme-color" content="">';
    applyTheme("dark", page.documentElement);
    expect(page.documentElement.dataset.theme).toBe("dark");
    expect(page.querySelector('meta[name="theme-color"]')?.getAttribute("content")).toBe(themeFrameColors.dark);
  });

  it.each(["light", "dark"] as const)("uses the %s frame token as the toolbar colour", (theme) => {
    const block = stylesheet.slice(stylesheet.indexOf(`:root[data-theme="${theme}"] {`));
    expect(/--frame:\s*(#[0-9a-f]{6});/.exec(block)?.[1]).toBe(themeFrameColors[theme]);
  });
});

describe("first-paint script", () => {
  const source = /<script>([\s\S]*?)<\/script>/.exec(indexHtml)?.[1] ?? "";

  function runFirstPaintScript(stored: string | null | "throws", systemPrefersDark: boolean) {
    const page = document.implementation.createHTMLDocument();
    page.head.innerHTML = '<meta name="theme-color" content="">';
    const storage = stored === "throws" ? throwingStorage : storageWith(stored);
    const run = new Function("localStorage", "matchMedia", "document", source);
    run(storage, () => ({ matches: systemPrefersDark }), page);
    return {
      theme: page.documentElement.getAttribute("data-theme"),
      color: page.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
    };
  }

  it("is present in the page before the application script", () => {
    expect(source).not.toBe("");
    expect(indexHtml.indexOf("<script>")).toBeLessThan(indexHtml.indexOf('<script type="module"'));
    expect(source).toContain(themeStorageKey);
  });

  it.each(cases)("agrees with resolveTheme for %s with a dark device = %s", (preference, systemPrefersDark, theme) => {
    const stored = preference === "system" ? null : preference;
    expect(runFirstPaintScript(stored, systemPrefersDark)).toEqual({ theme, color: themeFrameColors[theme] });
  });

  it.each([false, true])("follows the device when the stored value is invalid or unreadable (dark = %s)", (dark) => {
    const expected = resolveTheme("system", dark);
    expect(runFirstPaintScript("sepia", dark).theme).toBe(expected);
    expect(runFirstPaintScript("throws", dark).theme).toBe(expected);
  });
});
