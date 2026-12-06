import { expect, fillWorkspace, forEachView, openStep, openWithAppearance, test, themes } from "./fixtures";

const widths = [320, 390, 768, 1280];

for (const theme of themes) {
  test(`long Hungarian labels fit from 320 px up in the ${theme} theme`, async ({ page }) => {
    test.slow();
    await openWithAppearance(page, theme);
    await fillWorkspace(page, "Hosszú feliratok próbája");

    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      let controls = 0;
      await forEachView(page, async (view) => {
      const layout = await page.evaluate(() => {
        const viewport = document.documentElement.clientWidth;
        const main = document.querySelector("main");
        const scrollsSideways = (element: Element) => {
          const overflow = getComputedStyle(element).overflowX;
          return overflow === "auto" || overflow === "scroll";
        };
        const insideSideScroller = (element: Element) => {
          for (let current = element.parentElement; current && current !== main; current = current.parentElement) {
            if (scrollsSideways(current)) return true;
          }
          return false;
        };
        const label = (element: Element) => (element.getAttribute("aria-label") ?? element.textContent ?? "")
          .trim().slice(0, 50);
        const texts = [...document.querySelectorAll(
          "button, a, .ui-segmented span, [data-ui=tag], [data-ui=status], label, h1, h2, h3, h4, th, legend, summary",
        )].filter((element) => element.getClientRects().length > 0);
        return {
          pageOverflow: document.documentElement.scrollWidth - viewport,
          sheetOverflow: main ? main.scrollWidth - main.clientWidth : 0,
          clipped: texts
            .filter((element) => element.scrollWidth > element.clientWidth + 1)
            .map(label),
          outside: texts
            .filter((element) => !insideSideScroller(element))
            .filter((element) => {
              const box = element.getBoundingClientRect();
              return box.right > viewport + 1 || box.left < -1;
            })
            .map(label),
          controls: texts.length,
        };
      });
      controls += layout.controls;
      expect(layout.pageOverflow, `${view} at ${width} px: the page scrolls sideways`).toBeLessThanOrEqual(0);
      expect(layout.sheetOverflow, `${view} at ${width} px: the sheet scrolls sideways`).toBeLessThanOrEqual(0);
      expect(layout.clipped, `${view} at ${width} px: text is cut off`).toEqual([]);
      expect(layout.outside, `${view} at ${width} px: text leaves the viewport`).toEqual([]);
      });
      expect(controls, `${width} px`).toBeGreaterThan(120);
    }
  });
}

test("state changes are instant when the system asks for reduced motion", async ({ page }) => {
  await page.goto("/");
  await fillWorkspace(page, "Mozgás");
  const durations = () => page.evaluate(() => {
    const seconds = (value: string) => Math.max(...value.split(",").map((part) => Number.parseFloat(part)));
    const toggle = document.querySelector(".ui-switch");
    const segment = document.querySelector(".ui-segmented input:not(:checked) + span");
    const button = document.querySelector("[data-ui=button]");
    const tab = document.querySelector("[role=tab]");
    const disclosure = document.querySelector("[data-ui=disclosure] summary svg");
    const stepLink = document.querySelector("[data-ui=step-navigation] a");
    if (!toggle || !segment || !button || !tab || !disclosure || !stepLink) {
      throw new Error("The controls under test are not on the page.");
    }
    return {
      switchTrack: seconds(getComputedStyle(toggle).transitionDuration),
      switchKnob: seconds(getComputedStyle(toggle, "::after").transitionDuration),
      segment: seconds(getComputedStyle(segment).transitionDuration),
      button: seconds(getComputedStyle(button).transitionDuration),
      tab: seconds(getComputedStyle(tab).transitionDuration),
      disclosure: seconds(getComputedStyle(disclosure).transitionDuration),
      stepLink: seconds(getComputedStyle(stepLink).transitionDuration),
    };
  });

  const moving = await durations();
  for (const duration of Object.values(moving)) {
    expect(duration).toBeGreaterThan(0);
    expect(duration).toBeLessThanOrEqual(0.15);
  }

  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await durations()).toEqual({
    switchTrack: 0, switchKnob: 0, segment: 0, button: 0, tab: 0, disclosure: 0, stepLink: 0,
  });

  await openStep(page, "palette");

  const contours = page.getByRole("switch", { name: "Kontúrok megjelenítése" });
  const before = await contours.isChecked();
  await contours.click();
  expect(await contours.isChecked()).toBe(!before);
  const knobSettled = await contours.evaluate((element) => element.getAnimations({ subtree: true }).length);
  expect(knobSettled).toBe(0);
});
