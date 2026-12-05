import type { Page } from "@playwright/test";
import { expect, fillWorkspace, openWithAppearance, test, themes } from "./fixtures";

/** Helpers that run inside the page; installed once per test. */
async function installProbes(page: Page): Promise<void> {
  await page.evaluate(() => {
    const probes = {
      /** A colour token as it resolves where the element stands (the frame and the sheet differ). */
      token(element: Element, name: string): string {
        const probe = document.createElement("span");
        probe.style.color = `var(--${name})`;
        (element.parentElement ?? document.body).append(probe);
        const colour = getComputedStyle(probe).color;
        probe.remove();
        return colour;
      },
      isTransparent(colour: string): boolean {
        return colour === "transparent" || /rgba\([^)]*,\s*0\)$/.test(colour);
      },
      backgroundBehind(element: Element): string {
        for (let current = element.parentElement; current; current = current.parentElement) {
          const colour = getComputedStyle(current).backgroundColor;
          if (!probes.isTransparent(colour)) return colour;
        }
        return getComputedStyle(document.documentElement).backgroundColor;
      },
      luminance(colour: string): number {
        const [red = 0, green = 0, blue = 0] = (colour.match(/[\d.]+/g) ?? []).slice(0, 3).map((part) => {
          const value = Number(part) / 255;
          return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
      },
      contrast(first: string, second: string): number {
        const [lighter = 0, darker = 0] = [probes.luminance(first), probes.luminance(second)].sort((a, b) => b - a);
        return (lighter + 0.05) / (darker + 0.05);
      },
      describe(element: Element): string {
        const text = (element.getAttribute("aria-label") ?? element.textContent ?? "").trim().slice(0, 40);
        return `<${element.tagName.toLowerCase()} ${element.getAttribute("data-ui") ?? ""}> ${text}`;
      },
    };
    Object.assign(window, { probes });
  });
}

type Probes = {
  token(element: Element, name: string): string;
  isTransparent(colour: string): boolean;
  backgroundBehind(element: Element): string;
  luminance(colour: string): number;
  contrast(first: string, second: string): number;
  describe(element: Element): string;
};

declare global {
  interface Window {
    probes: Probes;
  }
}

for (const theme of themes) {
  test(`the ${theme} theme keeps the visual rules in a filled workspace`, async ({ page }) => {
    test.slow();
    // Colours are read as they settle, without waiting out hover and state transitions.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openWithAppearance(page, theme);
    await fillWorkspace(page, "Vizuális szabályok");
    await installProbes(page);

    await test.step("one accent-filled action per section at most", async () => {
      const perSection = await page.locator("[data-ui=surface]").evaluateAll((surfaces) => surfaces.map((surface) => {
        const accent = window.probes.token(surface, "accent");
        return [...surface.querySelectorAll("button")]
          .filter((button) => getComputedStyle(button).backgroundColor === accent)
          .map((button) => window.probes.describe(button));
      }));
      expect(perSection.length).toBeGreaterThanOrEqual(6);
      expect(perSection.filter((buttons) => buttons.length > 1)).toEqual([]);
      expect(perSection.flat().length).toBeGreaterThanOrEqual(3);
    });

    await test.step("flat fills: no gradient anywhere", async () => {
      const gradients = await page.evaluate(() => [...document.querySelectorAll("body, body *")]
        .filter((element) => ["", "::before", "::after"]
          .some((pseudo) => getComputedStyle(element, pseudo || null).backgroundImage.includes("gradient")))
        .map((element) => window.probes.describe(element)));
      expect(gradients).toEqual([]);
    });

    await test.step("sections are separate surfaces with an edge and a shadow", async () => {
      const surfaces = await page.locator("[data-ui=surface]").evaluateAll((elements) => elements.map((element) => {
        const style = getComputedStyle(element);
        const box = element.getBoundingClientRect();
        return {
          name: window.probes.describe(element.querySelector("[data-type-role=title]") ?? element),
          borderWidth: style.borderTopWidth,
          borderColour: style.borderTopColor,
          line: window.probes.token(element, "line"),
          shadow: style.boxShadow,
          fill: style.backgroundColor,
          sheet: window.probes.backgroundBehind(element),
          nested: element.parentElement?.closest("[data-ui=surface]") !== null,
          top: box.top,
          bottom: box.bottom,
        };
      }));
      for (const surface of surfaces) {
        expect(surface.borderWidth, surface.name).toBe("1px");
        expect(surface.borderColour, surface.name).toBe(surface.line);
        expect(surface.shadow, surface.name).not.toBe("none");
        expect(surface.fill, surface.name).not.toBe(surface.sheet);
        expect(surface.nested, surface.name).toBe(false);
      }
      const gaps = surfaces.slice(1).map((surface, index) => Math.round(surface.top - (surfaces[index]?.bottom ?? 0)));
      expect(gaps).toEqual(gaps.map(() => 32));
    });

    await test.step("only surfaces, notices and floating layers cast a shadow", async () => {
      const others = await page.evaluate(() => [...document.querySelectorAll("body *")]
        .filter((element) => getComputedStyle(element).boxShadow !== "none")
        .filter((element) => !element.matches("[data-ui=surface], [data-ui=status], dialog, select, option"))
        .map((element) => window.probes.describe(element)));
      expect(others).toEqual([]);
      const notices = await page.locator("[data-ui=status]").evaluateAll((elements) => elements.map((element) => {
        const style = getComputedStyle(element);
        return style.boxShadow !== "none" && style.borderTopWidth === "1px"
          && style.borderTopColor === window.probes.token(element, "line");
      }));
      expect(notices.length).toBeGreaterThan(2);
      expect(notices).toEqual(notices.map(() => true));
    });

    await test.step("controls have quiet 1 px outlines", async () => {
      const selector = [
        "[data-ui=button]", "[data-ui=icon-button]", "[data-ui=input]", "[data-ui=select]", "[data-ui=switch]",
        "[data-ui=stepper]", "[data-ui=tag]", "[data-ui=segmented]", "[data-ui=swatch]", "dialog",
      ].join(", ");
      const report = await page.locator(selector).evaluateAll((controls) => {
        const problems: string[] = [];
        for (const control of controls) {
          const style = getComputedStyle(control);
          const invalid = control.matches("[aria-invalid=true], :has([aria-invalid=true])");
          const allowed = [
            window.probes.token(control, "line-control"),
            window.probes.token(control, "line"),
            style.backgroundColor,
            ...(invalid ? [window.probes.token(control, "danger")] : []),
          ];
          const ink = window.probes.token(control, "ink");
          for (const side of ["Top", "Right", "Bottom", "Left"] as const) {
            const width = Number.parseFloat(style[`border${side}Width`]);
            const colour = style[`border${side}Color`];
            if (width === 0 || window.probes.isTransparent(colour)) continue;
            if (width > 1) problems.push(`${window.probes.describe(control)}: ${side} border is ${width}px`);
            if (colour === ink) problems.push(`${window.probes.describe(control)}: ${side} border has the text colour`);
            if (!allowed.includes(colour)) {
              problems.push(`${window.probes.describe(control)}: ${side} border ${colour} is not a quiet line`);
            }
          }
        }
        return { count: controls.length, problems };
      });
      expect(report.count).toBeGreaterThan(40);
      expect(report.problems).toEqual([]);
    });

    await test.step("headings descend from the view title to body text", async () => {
      const type = await page.evaluate(() => {
        const sizes = (role: string) => [...document.querySelectorAll(`main [data-type-role=${role}]`)]
          .map((element) => Number.parseFloat(getComputedStyle(element).fontSize));
        const families = (role: string) => [...new Set([...document.querySelectorAll(`main [data-type-role=${role}]`)]
          .map((element) => getComputedStyle(element).fontFamily.split(",")[0]?.replaceAll('"', "").trim()))];
        const subheading = document.querySelector("main [data-type-role=subheading]");
        return {
          display: sizes("display"),
          title: sizes("title"),
          heading: sizes("heading"),
          subheading: sizes("subheading"),
          body: Number.parseFloat(getComputedStyle(document.body).fontSize),
          bodyWeight: Number(getComputedStyle(document.body).fontWeight),
          subheadingWeight: subheading ? Number(getComputedStyle(subheading).fontWeight) : 0,
          families: {
            display: families("display"),
            title: families("title"),
            heading: families("heading"),
            subheading: families("subheading"),
          },
          titlesPerSurface: [...document.querySelectorAll("[data-ui=surface]")]
            .map((surface) => surface.querySelectorAll("[data-type-role=title]").length),
          eyebrows: document.querySelectorAll("[data-type-role=eyebrow]").length,
          uppercase: [...document.querySelectorAll("body *")]
            .filter((element) => getComputedStyle(element).textTransform === "uppercase"
              && element.parentElement !== null
              && getComputedStyle(element.parentElement).textTransform !== "uppercase").length,
          smallest: Math.min(...[...document.querySelectorAll("body *")]
            .filter((element) => [...element.childNodes]
              .some((node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? "").trim() !== ""))
            .filter((element) => element.getClientRects().length > 0)
            .map((element) => Number.parseFloat(getComputedStyle(element).fontSize))),
        };
      });
      expect(type.display).toHaveLength(1);
      expect(type.titlesPerSurface).toEqual(type.titlesPerSurface.map(() => 1));
      expect(type.heading.length).toBeGreaterThan(3);
      expect(type.subheading.length).toBeGreaterThan(3);
      expect(type.display[0]).toBeGreaterThan(Math.max(...type.title));
      expect(Math.min(...type.title)).toBeGreaterThan(Math.max(...type.heading));
      expect(Math.min(...type.heading)).toBeGreaterThan(Math.max(...type.subheading));
      // A subheading is as large as body text and is told apart by its weight.
      expect(Math.min(...type.subheading)).toBeGreaterThanOrEqual(type.body);
      expect(type.subheadingWeight).toBeGreaterThan(type.bodyWeight);
      expect(type.families.display).toEqual(["Fraunces Variable"]);
      expect(type.families.title).toEqual(["Fraunces Variable"]);
      expect(type.families.heading).toEqual(["DM Sans Variable"]);
      expect(type.families.subheading).toEqual(["DM Sans Variable"]);
      expect(type.eyebrows).toBe(1);
      expect(type.uppercase).toBe(1);
      expect(type.smallest).toBeGreaterThanOrEqual(12);
    });

    await test.step("every element reached with Tab shows the focus ring", async () => {
      await page.locator("#language-select").focus();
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
          };
        });
        if (!state || state.visited) break;
        seen.push(state.name);
        if (!state.focusVisible) problems.push(`${state.name}: is not focus-visible`);
        if (state.slider) continue;
        if (state.outlineStyle !== "solid" || state.outlineWidth < 2) {
          problems.push(`${state.name}: outline ${state.outlineStyle} ${state.outlineWidth}px`);
        } else if (state.colour !== state.expected) {
          problems.push(`${state.name}: ring ${state.colour}, expected ${state.expected}`);
        } else if (state.contrast < 3) {
          problems.push(`${state.name}: ring contrast ${state.contrast.toFixed(2)}`);
        }
      }
      expect(seen.length).toBeGreaterThan(40);
      expect(problems).toEqual([]);
    });

    await test.step("a focused slider shows the ring around its thumb", async () => {
      const slider = page.getByRole("slider", { name: "Keret mérete" });
      await slider.focus();
      await page.keyboard.press("ArrowLeft");
      const track = slider.locator("xpath=..");
      const focus = await track.evaluate((element) => window.probes.token(element, "focus"));
      const png = (await track.screenshot()).toString("base64");
      const ringPixels = await page.evaluate(async ({ source, colour }) => {
        const image = new Image();
        image.src = `data:image/png;base64,${source}`;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const context = canvas.getContext("2d");
        if (!context) return 0;
        context.drawImage(image, 0, 0);
        const target = (colour.match(/\d+/g) ?? []).map(Number);
        const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
        let count = 0;
        for (let index = 0; index < data.length; index += 4) {
          if (target.every((channel, offset) => Math.abs(channel - (data[index + offset] ?? 0)) <= 8)) count += 1;
        }
        return count;
      }, { source: png, colour: focus });
      expect(ringPixels).toBeGreaterThan(60);
    });
  });
}
