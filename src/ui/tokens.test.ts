import { describe, expect, it } from "vitest";
import stylesheet from "../styles.css?raw";
import { contrastRatio, parseHexColor } from "./contrast";

type Theme = "light" | "dark";

function tokenBlock(theme: Theme): Map<string, string> {
  const start = stylesheet.indexOf(`:root[data-theme="${theme}"] {`);
  if (start < 0) throw new Error(`No token block for the ${theme} theme.`);
  const end = stylesheet.indexOf("}", start);
  const tokens = new Map<string, string>();
  for (const match of stylesheet.slice(start, end).matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) {
    tokens.set(match[1], match[2].trim());
  }
  return tokens;
}

const blocks: Record<Theme, Map<string, string>> = {
  light: tokenBlock("light"),
  dark: tokenBlock("dark"),
};

// The manual names the sheet's context tokens without their "sheet-" prefix.
const sheetNames: Record<string, string> = {
  ink: "sheet-ink",
  muted: "sheet-muted",
  sunken: "sheet-sunken",
  line: "sheet-line",
  "line-control": "sheet-line-control",
  "line-strong": "sheet-line-strong",
};

function ratio(theme: Theme, foreground: string, background: string): number {
  const read = (name: string) => {
    const value = blocks[theme].get(sheetNames[name] ?? name);
    if (!value) throw new Error(`Token ${name} is missing in the ${theme} theme.`);
    return parseHexColor(value);
  };
  return contrastRatio(read(foreground), read(background));
}

const sheetBackgrounds = ["canvas", "surface", "raised", "sunken"];
const themes: Theme[] = ["light", "dark"];

describe("design tokens", () => {
  it("defines the same token names in both themes", () => {
    expect([...blocks.light.keys()].sort()).toEqual([...blocks.dark.keys()].sort());
    expect(blocks.light.size).toBeGreaterThan(30);
  });

  it("sets the colour scheme of each theme", () => {
    expect(stylesheet).toMatch(/\[data-theme="light"\] \{\s*color-scheme: light;/);
    expect(stylesheet).toMatch(/\[data-theme="dark"\] \{\s*color-scheme: dark;/);
  });

  describe.each(themes)("%s theme contrast", (theme) => {
    it.each(sheetBackgrounds)("text is readable on %s", (background) => {
      for (const text of ["ink", "muted", "accent-text", "success", "warning", "danger"]) {
        expect(ratio(theme, text, background), `${text} on ${background}`).toBeGreaterThanOrEqual(4.5);
      }
      expect(ratio(theme, "ink", background), `ink on ${background}`).toBeGreaterThanOrEqual(7);
    });

    it("text on filled elements is readable", () => {
      expect(ratio(theme, "on-accent", "accent")).toBeGreaterThanOrEqual(4.5);
      expect(ratio(theme, "on-accent", "accent-hover")).toBeGreaterThanOrEqual(4.5);
      expect(ratio(theme, "on-frame-muted", "frame")).toBeGreaterThanOrEqual(4.5);
      expect(ratio(theme, "on-strong", "strong")).toBeGreaterThanOrEqual(7);
      expect(ratio(theme, "on-frame", "frame")).toBeGreaterThanOrEqual(7);
    });

    it.each(sheetBackgrounds)("state indicators reach 3:1 on %s", (background) => {
      for (const indicator of ["line-strong", "accent", "strong"]) {
        expect(ratio(theme, indicator, background), `${indicator} on ${background}`).toBeGreaterThanOrEqual(3);
      }
    });

    it.each(["canvas", "surface", "raised"])("the control outline is quiet but present on %s", (background) => {
      const value = ratio(theme, "line-control", background);
      expect(value).toBeGreaterThanOrEqual(1.5);
      expect(value).toBeLessThan(3);
    });
  });
});
