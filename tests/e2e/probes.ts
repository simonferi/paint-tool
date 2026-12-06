import type { Page } from "@playwright/test";

export type Probes = {
  token(element: Element, name: string): string;
  isTransparent(colour: string): boolean;
  backgroundBehind(element: Element): string;
  luminance(colour: string): number;
  contrast(first: string, second: string): number;
  describe(element: Element): string;
  shown(element: Element): boolean;
};

declare global {
  interface Window {
    probes: Probes;
  }
}

/** Helpers that run inside the page; installed once per page load. */
export async function installProbes(page: Page): Promise<void> {
  await page.evaluate(() => {
    const probes: Probes = {
      /** A colour token as it resolves where the element stands (the frame and the sheet differ). */
      token(element, name) {
        const probe = document.createElement("span");
        probe.style.color = `var(--${name})`;
        // A dialog opened from the frame is drawn in the sheet's colours, which it declares itself.
        const host = element.matches(".on-sheet, .on-frame") ? element : element.parentElement;
        (host ?? document.body).append(probe);
        const colour = getComputedStyle(probe).color;
        probe.remove();
        return colour;
      },
      isTransparent(colour) {
        return colour === "transparent" || /rgba\([^)]*,\s*0\)$/.test(colour);
      },
      backgroundBehind(element) {
        for (let current = element.parentElement; current; current = current.parentElement) {
          const colour = getComputedStyle(current).backgroundColor;
          if (!probes.isTransparent(colour)) return colour;
        }
        return getComputedStyle(document.documentElement).backgroundColor;
      },
      luminance(colour) {
        const [red = 0, green = 0, blue = 0] = (colour.match(/[\d.]+/g) ?? []).slice(0, 3).map((part) => {
          const value = Number(part) / 255;
          return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
      },
      contrast(first, second) {
        const [lighter = 0, darker = 0] = [probes.luminance(first), probes.luminance(second)].sort((a, b) => b - a);
        return (lighter + 0.05) / (darker + 0.05);
      },
      describe(element) {
        const text = (element.getAttribute("aria-label") ?? element.textContent ?? "").trim().slice(0, 40);
        return `<${element.tagName.toLowerCase()} ${element.getAttribute("data-ui") ?? ""}> ${text}`;
      },
      /** Whether the element is laid out: an element of a step that is not open is not. */
      shown(element) {
        return element.getClientRects().length > 0;
      },
    };
    Object.assign(window, { probes });
  });
}

/**
 * Walks the page with Tab from its first control until focus returns to a
 * control it has already visited, and reports every stop whose focus ring is
 * missing, has the wrong colour or is hard to see.
 */
export async function focusRingWalk(page: Page): Promise<{ seen: string[]; problems: string[] }> {
  await page.evaluate(() => {
    document.querySelectorAll("[data-visited]").forEach((element) => element.removeAttribute("data-visited"));
  });
  await page.locator("[data-ui=project-button]").focus();
  await page.keyboard.press("Shift+Tab");
  const seen: string[] = [];
  const problems: string[] = [];
  for (let stop = 0; stop < 300; stop += 1) {
    await page.keyboard.press("Tab");
    const state = await page.evaluate(() => {
      const element = document.activeElement;
      if (!element || element === document.body) return null;
      const slider = element.matches(".ui-slider input");
      const besideInput = element.matches(".ui-segmented input, input[type=file]") ? element.nextElementSibling : null;
      const own = getComputedStyle(element);
      const wrapper = own.outlineStyle === "none" || Number.parseFloat(own.outlineWidth) === 0
        ? element.closest("[data-focus-ring]")
        : null;
      const ringed = besideInput ?? wrapper ?? element;
      const style = getComputedStyle(ringed);
      const colour = style.outlineColor;
      const visited = element.hasAttribute("data-visited");
      element.setAttribute("data-visited", "");
      const box = ringed.getBoundingClientRect();
      return {
        visited,
        name: window.probes.describe(element),
        slider,
        focusVisible: element.matches(":focus-visible"),
        outlineStyle: style.outlineStyle,
        outlineWidth: Number.parseFloat(style.outlineWidth),
        expected: window.probes.token(ringed, "focus"),
        colour,
        contrast: window.probes.contrast(colour, window.probes.backgroundBehind(ringed)),
        laidOut: box.width > 0 && box.height > 0,
      };
    });
    if (!state || state.visited) break;
    seen.push(state.name);
    if (!state.focusVisible) problems.push(`${state.name}: is not focus-visible`);
    if (!state.laidOut) problems.push(`${state.name}: is focused but not shown`);
    if (state.slider) continue;
    if (state.outlineStyle !== "solid" || state.outlineWidth < 2) {
      problems.push(`${state.name}: outline ${state.outlineStyle} ${state.outlineWidth}px`);
    } else if (state.colour !== state.expected) {
      problems.push(`${state.name}: ring ${state.colour}, expected ${state.expected}`);
    } else if (state.contrast < 3) {
      problems.push(`${state.name}: ring contrast ${state.contrast.toFixed(2)}`);
    }
  }
  return { seen, problems };
}
