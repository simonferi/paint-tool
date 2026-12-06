import type { Page } from "@playwright/test";
import {
  expect,
  fillLargeWorkspace,
  forEachView,
  openStep,
  stepNames,
  stepPanel,
  test,
} from "./fixtures";

/** Widths of the page, of the sheet and of everything that could push them sideways. */
async function sidewaysOverflow(page: Page) {
  return page.evaluate(() => {
    const root = document.documentElement;
    const main = document.querySelector("main");
    const label = (element: Element) => (element.getAttribute("aria-label") ?? element.textContent ?? "")
      .trim().slice(0, 50);
    const shown = (selector: string) => [...document.querySelectorAll(selector)]
      .filter((element) => element.getClientRects().length > 0);
    return {
      page: root.scrollWidth - root.clientWidth,
      sheet: main ? main.scrollWidth - main.clientWidth : 0,
      clippedButtons: shown("button, [data-ui=link-button], [role=tab], summary")
        .filter((element) => element.scrollWidth > element.clientWidth + 1)
        .map(label),
      // A table may be wider than a narrow screen only inside a container that scrolls by itself.
      looseTables: shown("table")
        .filter((table) => table.getBoundingClientRect().right > root.clientWidth + 1)
        .filter((table) => {
          for (let current = table.parentElement; current && current !== main; current = current.parentElement) {
            const overflow = getComputedStyle(current).overflowX;
            if (overflow === "auto" || overflow === "scroll") return false;
          }
          return true;
        }).length,
      buttons: shown("button, [data-ui=link-button], [role=tab], summary").length,
    };
  });
}

test("no step scrolls sideways from 320 px up, with a palette and a catalog set", async ({ page }) => {
  test.slow();
  await page.goto("/");
  await fillLargeWorkspace(page, "Keskeny képernyő");

  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    let buttons = 0;
    await forEachView(page, async (view) => {
      const overflow = await sidewaysOverflow(page);
      expect(overflow.page, `${view} at ${width} px: the page scrolls sideways`).toBeLessThanOrEqual(0);
      expect(overflow.sheet, `${view} at ${width} px: the sheet scrolls sideways`).toBeLessThanOrEqual(0);
      expect(overflow.clippedButtons, `${view} at ${width} px: a button's text is cut off`).toEqual([]);
      expect(overflow.looseTables, `${view} at ${width} px: a table leaves the screen`).toBe(0);
      buttons += overflow.buttons;
    });
    expect(buttons, `${width} px`).toBeGreaterThan(100);
  }
});

test("the step navigation is a rail beside the sheet on wide screens", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  await fillLargeWorkspace(page, "Széles képernyő");

  const navigation = page.locator("[data-ui=step-navigation]");
  const [rail, sheet] = await Promise.all([navigation.boundingBox(), page.locator("main").boundingBox()]);
  expect((rail?.x ?? 0) + (rail?.width ?? 0)).toBeLessThanOrEqual((sheet?.x ?? 0) + 1);
  expect(Math.abs((rail?.y ?? 0) - (sheet?.y ?? -99))).toBeLessThanOrEqual(1);
  await expect(navigation.locator("[data-ui=step-summary]").first()).toBeVisible();

  for (const step of stepNames) {
    await openStep(page, step);
    await expect(page.locator(`#step-heading-${step}`)).toBeInViewport({ ratio: 1 });
  }

  await test.step("only the sheet scrolls; the top bar and the rail stay in place", async () => {
    await openStep(page, "paint");
    await page.locator("[data-ui=paint-row]").last().scrollIntoViewIfNeeded();
    await expect(page.locator("[data-ui=paint-row]").last()).toBeInViewport();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await expect(page.locator("[data-ui=top-bar]")).toBeInViewport({ ratio: 1 });
    await expect(navigation.locator('a[href="#images"]')).toBeInViewport({ ratio: 1 });
    // A step opens at its top, wherever the previous one was scrolled to.
    await openStep(page, "palette");
    await expect(page.locator("#step-heading-palette")).toBeInViewport({ ratio: 1 });
  });
});

test("the step navigation is a sticky strip above the sheet on narrow screens", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await fillLargeWorkspace(page, "Telefon");

  const navigation = page.locator("[data-ui=step-navigation]");
  const [strip, sheet] = await Promise.all([navigation.boundingBox(), page.locator("main").boundingBox()]);
  expect((strip?.y ?? 0) + (strip?.height ?? 0)).toBeLessThanOrEqual((sheet?.y ?? 0) + 1);
  expect(strip?.width).toBe(390);
  await expect(navigation.locator("[data-ui=step-summary]").first()).toBeHidden();

  for (const step of stepNames) {
    await openStep(page, step);
    await expect(page.locator(`#step-heading-${step}`)).toBeInViewport({ ratio: 1 });
    // The strip scrolls sideways by itself, and brings the open step into view.
    await expect(navigation.locator(`a[href="#${step}"]`)).toBeInViewport({ ratio: 1 });
    await expect(navigation.locator(`a[href="#${step}"] [data-ui=step-state]`)).toBeVisible();
  }

  await test.step("the strip stays at the top while the step scrolls under it", async () => {
    await openStep(page, "paint");
    const rows = page.locator("[data-ui=paint-row]");
    await rows.nth(25).scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
    const stuck = await navigation.boundingBox();
    expect(stuck?.y).toBe(0);
    await expect(navigation.locator('a[href="#paint"]')).toBeInViewport({ ratio: 1 });
    // The inventory's own toolbar sticks below the strip, not behind it.
    const toolbar = await page.locator("[data-ui=inventory-toolbar]").boundingBox();
    expect(Math.abs((toolbar?.y ?? -99) - (stuck?.height ?? 0))).toBeLessThanOrEqual(1);
    await expect(stepPanel(page, "paint").locator("[data-action=add-paint]")).toBeInViewport({ ratio: 1 });

    await navigation.locator('a[href="#tone"]').click();
    await expect(page.locator("#step-heading-tone")).toBeInViewport({ ratio: 1 });
    await expect(page.locator("[data-ui=top-bar]")).toBeInViewport();
  });
});

test("steps, views and disclosures change at once when reduced motion is requested", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await fillLargeWorkspace(page, "Csökkentett mozgás");

  const durations = await page.evaluate(() => {
    const longest = (value: string) => Math.max(...value.split(",").map((part) => Number.parseFloat(part)));
    const of = (selector: string, pseudo?: string) => [...document.querySelectorAll(selector)].map((element) => {
      const style = getComputedStyle(element, pseudo);
      return Math.max(longest(style.transitionDuration), longest(style.animationDuration));
    });
    return {
      panels: of("[data-ui=step-panel]"),
      tabs: of("[role=tab]"),
      tabUnderlines: of("[role=tab]", "::after"),
      tabPanels: of("[role=tabpanel]"),
      disclosures: of("[data-ui=disclosure], [data-ui=disclosure] summary, [data-ui=disclosure] summary svg"),
      stepLinks: of("[data-ui=step-navigation] a"),
      dialogs: of("dialog"),
    };
  });
  expect(durations.panels).toEqual([0, 0, 0, 0, 0]);
  expect(durations.tabs).toEqual([0, 0, 0]);
  expect(durations.tabUnderlines).toEqual([0, 0, 0]);
  expect(durations.tabPanels).toEqual([0, 0, 0]);
  expect(durations.disclosures.length).toBeGreaterThanOrEqual(6);
  expect(Math.max(...durations.disclosures)).toBe(0);
  expect(durations.stepLinks).toEqual([0, 0, 0, 0, 0]);
  expect(Math.max(...durations.dialogs)).toBe(0);

  // A step opens without an animation running on it.
  await openStep(page, "composition");
  const running = await stepPanel(page, "composition")
    .evaluate((panel) => panel.getAnimations({ subtree: true }).length);
  expect(running).toBe(0);
});
