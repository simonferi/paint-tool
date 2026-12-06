import type { Locator, Page } from "@playwright/test";
import {
  addPaint,
  createProject,
  expect,
  fillWorkspace,
  forEachView,
  fourColourPng,
  makePalette,
  openPaintView,
  openStep,
  openWithAppearance,
  projectButton,
  stepNames,
  stepPanel,
  test,
  themes,
  uploadImage,
  type StepName,
} from "./fixtures";
import { focusRingWalk, installProbes } from "./probes";

/** The entry of a step in the step navigation. */
function navLink(page: Page, step: StepName): Locator {
  return page.locator(`[data-ui=step-navigation] a[href="#${step}"]`);
}

async function expectOnlyOpen(page: Page, open: StepName): Promise<void> {
  for (const step of stepNames) {
    if (step === open) await expect(stepPanel(page, step)).toBeVisible();
    else await expect(stepPanel(page, step)).toBeHidden();
  }
  await expect(page.locator("[data-ui=step-navigation] [aria-current=step]")).toHaveCount(1);
  await expect(navLink(page, open)).toHaveAttribute("aria-current", "step");
  await expect(page.locator("[data-type-role=display]").filter({ visible: true })).toHaveCount(1);
}

/** Uploads store images in the browser's own storage after a confirmation, which the tests give. */
function acceptDialogs(page: Page): void {
  page.on("dialog", (dialog) => void dialog.accept());
}

test("one step is shown at a time and each step has its own address", async ({ page }) => {
  acceptDialogs(page);
  await page.goto("/");
  await createProject(page, "Lépések");
  await expectOnlyOpen(page, "images");
  await expect(stepPanel(page, "images").locator("[data-type-role=eyebrow]")).toHaveText("1. lépés / 5");

  await test.step("a step chosen in the navigation opens, with focus on its heading", async () => {
    await navLink(page, "tone").click();
    await expectOnlyOpen(page, "tone");
    await expect(page).toHaveURL(/#tone$/);
    await expect(page.locator("#step-heading-tone")).toBeFocused();
    await expect(page.locator("#step-heading-tone")).toHaveText("Tónus");
    await expect(stepPanel(page, "tone").locator("[data-type-role=eyebrow]")).toHaveText("3. lépés / 5");
    // From the heading, the next Tab press reaches the step's own first control.
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement?.closest("[data-ui=step-panel]")?.id)).toBe("panel-tone");
  });

  await test.step("a reload keeps the open step", async () => {
    await page.reload();
    await expect(projectButton(page)).toContainText("Lépések");
    await expectOnlyOpen(page, "tone");
  });

  await test.step("the previous and next actions lead to the neighbouring steps", async () => {
    await stepPanel(page, "tone").getByRole("link", { name: "Tovább: Paletta és térképek" }).click();
    await expectOnlyOpen(page, "palette");
    await expect(page.locator("#step-heading-palette")).toBeFocused();
    await stepPanel(page, "palette").getByRole("link", { name: "Vissza: Tónus" }).click();
    await expectOnlyOpen(page, "tone");
    await expect(page.locator("#step-heading-tone")).toBeFocused();
  });

  await test.step("the browser's back and forward actions move between the visited steps", async () => {
    await page.goBack();
    await expectOnlyOpen(page, "palette");
    await page.goBack();
    await expectOnlyOpen(page, "tone");
    await page.goForward();
    await expectOnlyOpen(page, "palette");
  });

  await test.step("the first step has no previous action and the last no next action", async () => {
    await openStep(page, "images");
    await expect(stepPanel(page, "images").getByRole("link", { name: /^Vissza:/ })).toHaveCount(0);
    await expect(stepPanel(page, "images").getByRole("link", { name: "Tovább: Kompozíció" })).toBeVisible();
    await openStep(page, "paint");
    await expect(stepPanel(page, "paint").getByRole("link", { name: /^Tovább:/ })).toHaveCount(0);
    await expect(stepPanel(page, "paint").getByRole("link", { name: "Vissza: Paletta és térképek" })).toBeVisible();
  });

  await test.step("addresses of the earlier single-page layout open the matching step", async () => {
    await page.goto("/#step-analysis");
    await expectOnlyOpen(page, "images");
    await page.goto("/#step-paint-planning");
    await expectOnlyOpen(page, "paint");
    await page.goto("/#step-tone-lab");
    await expectOnlyOpen(page, "tone");
    await page.goto("/#nincs-ilyen");
    await expectOnlyOpen(page, "images");
  });
});

test("the navigation reports each step's state and result", async ({ page }) => {
  acceptDialogs(page);
  await page.goto("/");
  await createProject(page, "Állapotok");
  for (const step of stepNames) {
    await expect(navLink(page, step)).toHaveAttribute("data-state", "not-started");
    await expect(navLink(page, step)).toContainText("Nincs elkezdve");
  }

  await test.step("after the reference upload", async () => {
    await uploadImage(page, 0, "referencia.png", await fourColourPng(page));
    await expect(navLink(page, "images")).toHaveAttribute("data-state", "complete");
    await expect(navLink(page, "images")).toContainText("Kész · Referencia");
    await expect(navLink(page, "composition")).toHaveAttribute("data-state", "complete");
    await expect(navLink(page, "composition")).toContainText("szabad arány · 3 × 3");
    await expect(navLink(page, "tone")).toHaveAttribute("data-state", "ready");
    await expect(navLink(page, "tone")).toContainText("Használatra kész");
    await expect(navLink(page, "palette")).toHaveAttribute("data-state", "ready");
    await expect(navLink(page, "paint")).toHaveAttribute("data-state", "not-started");

    await uploadImage(page, 1, "keszulo.png", await fourColourPng(page));
    await expect(navLink(page, "images")).toContainText("Kész · Referencia és készülő kép");
  });

  await test.step("after generating a palette", async () => {
    await makePalette(page, 4);
    await expect(navLink(page, "palette")).toHaveAttribute("data-state", "complete");
    await expect(navLink(page, "palette")).toContainText("Kész · 4 szín");
  });

  const palette = stepPanel(page, "palette");
  const swatches = palette.locator("[data-ui=swatch-list] [data-ui=option-row]");
  await test.step("the palette and the selected map are kept while another step is open", async () => {
    await expect(swatches).toHaveCount(5);
    await swatches.nth(2).click();
    await expect(swatches.nth(2)).toHaveAttribute("aria-pressed", "true");
    const caption = await palette.locator("[data-ui=map-caption]").innerText();
    await openStep(page, "tone");
    await openStep(page, "palette");
    await expect(swatches).toHaveCount(5);
    await expect(swatches.nth(2)).toHaveAttribute("aria-pressed", "true");
    await expect(palette.locator("[data-ui=map-caption]")).toHaveText(caption);
  });

  await test.step("a generation that ends while another step is open is reported and kept", async () => {
    await navLink(page, "palette").evaluate((link) => {
      const seen = [link.getAttribute("data-state") ?? ""];
      Object.assign(window, { paletteStates: seen });
      new MutationObserver(() => seen.push(link.getAttribute("data-state") ?? ""))
        .observe(link, { attributes: true, attributeFilter: ["data-state"] });
    });
    await page.getByLabel("Palettaszínek száma").selectOption("6");
    await page.getByRole("button", { name: "Paletta készítése" }).click();
    await navLink(page, "composition").click();
    await expectOnlyOpen(page, "composition");
    await expect(navLink(page, "palette")).toHaveAttribute("data-state", "complete");
    await expect(navLink(page, "palette")).toContainText(/Kész · \d szín/);
    const states = await page.evaluate(() => (window as unknown as { paletteStates: string[] }).paletteStates);
    expect(states).toContain("working");
    expect(states.at(-1)).toBe("complete");

    await openStep(page, "palette");
    await expect(palette.getByText(/A paletta elkészült: \d szín\./)).toBeVisible();
    // A new palette opens on the numbered map.
    await expect(swatches.first()).toHaveAttribute("aria-pressed", "true");
    await expect(palette.getByRole("img", { name: /Számozott palettatérkép/ })).toBeVisible();
  });

  await test.step("after adding a paint", async () => {
    await openStep(page, "paint");
    await addPaint(page, { manufacturer: "Műhely", name: "Kobaltkék", hex: "#1F4FA3" });
    await expect(navLink(page, "paint")).toHaveAttribute("data-state", "complete");
    await expect(navLink(page, "paint")).toContainText("Kész · Festékek: 1");
  });
});

test("a step that lacks its input names it and links to the step that provides it", async ({ page }) => {
  acceptDialogs(page);
  await page.goto("/");
  await createProject(page, "Előfeltételek");

  async function expectPrerequisite(panel: Locator, message: string, link: string, target: StepName) {
    const empty = panel.locator("[data-ui=empty]").filter({ visible: true });
    await expect(empty).toHaveCount(1);
    await expect(empty).toContainText(message);
    await empty.getByRole("link", { name: link }).click();
    await expectOnlyOpen(page, target);
  }
  const toImages = "A(z) Képek lépés megnyitása";
  const toPalette = "A(z) Paletta és térképek lépés megnyitása";

  await openStep(page, "composition");
  await expectPrerequisite(
    stepPanel(page, "composition"),
    "Tölts fel egy referenciaképet, hogy megjelenjen rajta a keret és a segédvonalak.",
    toImages,
    "images",
  );

  await openStep(page, "tone");
  await expectPrerequisite(
    stepPanel(page, "tone"),
    "Tölts fel képet a tónusváltozatok összehasonlításához.",
    toImages,
    "images",
  );

  await openStep(page, "palette");
  await expect(stepPanel(page, "palette").getByRole("button", { name: "Paletta készítése" })).toHaveCount(0);
  await expectPrerequisite(
    stepPanel(page, "palette"),
    "Tölts fel egy referencia- vagy készülő képet a paletta elkészítéséhez.",
    toImages,
    "images",
  );

  await openStep(page, "paint");
  await openPaintView(page, "Keverés");
  await expectPrerequisite(
    stepPanel(page, "paint"),
    "Készíts palettát, hogy a kinyert színekhez keverési javaslatok készüljenek.",
    toPalette,
    "palette",
  );

  await openStep(page, "paint");
  await openPaintView(page, "Mennyiségek");
  await expect(stepPanel(page, "paint").getByRole("table")).toHaveCount(0);
  await expectPrerequisite(
    stepPanel(page, "paint"),
    "Készíts palettát a festékszükséglet becsléséhez.",
    toPalette,
    "palette",
  );
});

test("an invalid grid is explained beside its fields and marks the step", async ({ page }) => {
  acceptDialogs(page);
  await page.goto("/");
  await createProject(page, "Hibás rács");
  await uploadImage(page, 0, "racs.png", await fourColourPng(page));
  await openStep(page, "composition");
  const composition = stepPanel(page, "composition");
  await page.getByLabel("Segédvonal-rács").selectOption("custom");
  const columns = page.getByRole("spinbutton", { name: "Oszlopok száma", exact: true });
  const message = "Az oszlopok és sorok száma 1 és 100 közötti egész szám legyen.";
  await expect(composition.getByText(message)).toHaveCount(0);
  await expect(composition.locator("[data-ui=step-status]"))
    .toContainText("Minden projektbeállítás automatikusan elmentve.");

  await columns.fill("0");
  await expect(columns).toHaveAttribute("aria-invalid", "true");
  const messageId = await columns.getAttribute("aria-describedby");
  expect(messageId).toBeTruthy();
  await expect(page.locator(`[id="${messageId}"]`)).toHaveText(message);
  await expect(composition.getByText(message)).toHaveCount(1);
  // The message stands with the fields it concerns, not in the step's status region.
  const [field, note] = await Promise.all([columns.boundingBox(), page.locator(`[id="${messageId}"]`).boundingBox()]);
  expect(Math.abs((note?.y ?? 0) - ((field?.y ?? 0) + (field?.height ?? 0)))).toBeLessThan(40);
  await expect(composition.locator("[data-ui=step-status]")).not.toContainText(message);
  await expect(composition.locator("[data-ui=step-status]"))
    .toContainText("Nem menthető, amíg a kompozíció beállításai hibásak.");
  await expect(navLink(page, "composition")).toHaveAttribute("data-state", "attention");
  await expect(navLink(page, "composition")).toContainText("Figyelmet igényel");

  await columns.fill("5");
  await expect(columns).not.toHaveAttribute("aria-invalid", "true");
  await expect(composition.getByText(message)).toHaveCount(0);
  await expect(navLink(page, "composition")).toHaveAttribute("data-state", "complete");
  await expect(navLink(page, "composition")).toContainText("szabad arány · 5 × 6");
  await expect(composition.locator("[data-ui=step-status]"))
    .toContainText("Minden projektbeállítás automatikusan elmentve.");
});

test("the composition preview is drawn when its step is opened after another one", async ({ page }) => {
  acceptDialogs(page);
  await page.goto("/");
  await createProject(page, "Előnézet");
  await uploadImage(page, 0, "elonezet.png", await fourColourPng(page));

  const canvas = page.locator("#panel-composition canvas").first();
  /** The size of the preview and the number of different colours drawn on it. */
  const drawn = () => canvas.evaluate((element) => {
    const preview = element as HTMLCanvasElement;
    const box = preview.getBoundingClientRect();
    const context = preview.getContext("2d");
    if (!context || preview.width === 0 || preview.height === 0) return { width: box.width, height: box.height, colours: 0 };
    const { data } = context.getImageData(0, 0, preview.width, preview.height);
    const colours = new Set<number>();
    for (let index = 0; index < data.length; index += 4 * 97) {
      colours.add(((data[index] ?? 0) << 16) | ((data[index + 1] ?? 0) << 8) | (data[index + 2] ?? 0));
    }
    return { width: box.width, height: box.height, colours: colours.size };
  });
  async function expectDrawn(): Promise<void> {
    await expect(canvas).toBeVisible();
    await expect.poll(async () => (await drawn()).colours).toBeGreaterThanOrEqual(4);
    const preview = await drawn();
    expect(preview.width).toBeGreaterThan(100);
    expect(preview.height).toBeGreaterThan(100);
  }

  await test.step("after a visit to Palette and maps", async () => {
    await openStep(page, "composition");
    await expectDrawn();
    await openStep(page, "palette");
    await expect(canvas).toBeHidden();
    await page.setViewportSize({ width: 1100, height: 700 });
    await openStep(page, "composition");
    await expectDrawn();
  });

  await test.step("when the page was loaded on another step", async () => {
    await page.goto("/#palette");
    await page.reload();
    await expect(stepPanel(page, "palette")).toBeVisible();
    await expect(canvas).toBeHidden();
    await openStep(page, "composition");
    await expectDrawn();
  });
});

for (const theme of themes) {
  test(`every control reached with Tab shows the focus ring in each step, ${theme} theme`, async ({ page }) => {
    test.slow();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openWithAppearance(page, theme);
    await fillWorkspace(page, "Billentyűzet");
    await installProbes(page);

    let stops = 0;
    await forEachView(page, async (view) => {
      const walk = await focusRingWalk(page);
      // The top bar and the navigation are eight stops; every step adds its own controls.
      expect(walk.seen.length, view).toBeGreaterThanOrEqual(11);
      expect(walk.problems, view).toEqual([]);
      stops += walk.seen.length;
    });
    expect(stops).toBeGreaterThan(100);
  });
}
