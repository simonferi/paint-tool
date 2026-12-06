import {
  addPaint,
  chooseOption,
  createProject,
  expect,
  fourColourPng,
  importCatalog,
  makePalette,
  openPaintView,
  openStep,
  paintForm,
  stepPanel,
  test,
  uploadImage,
} from "./fixtures";

test.beforeEach(async ({ page }) => {
  page.on("dialog", async (dialog) => {
    await dialog.accept();
  });
  await page.goto("/");
});

test("an empty inventory offers both ways to add paints, and a catalog import fills it", async ({ page }) => {
  await createProject(page, "Katalógus teszt");
  await uploadImage(page, 0, "katalogus-teszt.png", await fourColourPng(page));
  await makePalette(page, 4);
  await openStep(page, "paint");
  const paint = stepPanel(page, "paint");

  await expect(paint.getByText("Még nincs festék a készletben.")).toBeVisible();
  await expect(paint.getByRole("button", { name: "Festék hozzáadása" })).toBeVisible();
  await expect(paint.getByRole("button", { name: "Importálás katalógusból" })).toBeVisible();
  await expect(paint.locator("[data-ui=paint-list]")).toHaveCount(0);
  await expect(paint.locator("[data-ui=inventory-toolbar]")).toHaveCount(0);
  await expect(paintForm(page)).toBeHidden();
  await expect(page.getByLabel("Festékkatalógus")).toBeHidden();

  await paint.getByRole("button", { name: "Importálás katalógusból" }).click();
  const dialog = page.getByRole("dialog", { name: "Importálás katalógusból" });
  await expect(dialog.getByLabel("Festékkatalógus")).toBeFocused();
  await dialog.getByLabel("Festékkatalógus").selectOption("synthetic-demo");
  await expect(dialog.locator("[data-ui=catalog-source]")).not.toBeEmpty();
  await dialog.getByRole("button", { name: "Katalógus festékeinek importálása" }).click();
  await expect(dialog).toBeHidden();

  await expect(paint.locator("[data-ui=step-status]"))
    .toContainText("1 festék importálva innen: Synthetic format demonstration only.");
  const row = paint.locator("[data-ui=paint-row]");
  await expect(row).toHaveCount(1);
  await expect(row.getByText("Example only · Synthetic format example", { exact: true })).toBeVisible();
  await expect(row.getByText("csak HEX")).toBeVisible();
  await expect(paint.locator("[data-ui=paint-count]")).toHaveText("Festékek: 1");
  await expect(page.locator('[data-ui=step-navigation] a[href="#paint"]')).toContainText("Festékek: 1");

  await openPaintView(page, "Keverés");
  await chooseOption(page, "Keverési modell", /Kubelka/);
  await expect(paint.locator("[data-ui=mixing-list]").getByText("Nincs javaslat")).toHaveCount(4);
  await expect(paint.locator("[data-ui=mixing-detail]"))
    .toContainText("Ebben a projektben nincs kompatibilis spektrális reflexiós adatú festék.");
});

test("a catalog set is listed densely, can be filtered and keeps its actions in reach", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await createProject(page, "Nagy készlet");
  await openStep(page, "paint");
  const paint = stepPanel(page, "paint");
  await importCatalog(page, "daler-rowney-graduate-oil-36x22ml-set");

  const status = paint.locator("[data-ui=step-status]");
  await expect(status).toContainText(/36 festék importálva innen/);
  await expect(status).toContainText(/36 csak metaadatot tartalmazó minta színminta nélkül lett importálva/);
  const rows = paint.locator("[data-ui=paint-row]");
  await expect(rows).toHaveCount(36);
  await expect(paint.locator("[data-ui=paint-count]")).toHaveText("Festékek: 36");

  await test.step("at least twelve single-line rows fit on the screen", async () => {
    // Scrolled into the list, as when browsing it: the toolbar stays at the top and rows fill the rest.
    await rows.nth(20).scrollIntoViewIfNeeded();
    await expect(paint.getByRole("button", { name: "Festék hozzáadása" })).toBeInViewport({ ratio: 1 });
    const boxes = await rows.evaluateAll((elements) => elements.map((element) => {
      const box = element.getBoundingClientRect();
      return { top: box.top, bottom: box.bottom, height: box.height };
    }));
    const toolbar = await paint.locator("[data-ui=inventory-toolbar]").boundingBox();
    const visible = boxes.filter((box) => box.top >= (toolbar?.y ?? 0) + (toolbar?.height ?? 0) - 1 && box.bottom <= 900);
    expect(visible.length).toBeGreaterThanOrEqual(12);
    expect(Math.max(...boxes.map((box) => box.height))).toBeLessThanOrEqual(48);
  });

  await test.step("a paint without a display color says so and explains why it cannot be edited", async () => {
    await expect(rows.first()).toContainText("csak metaadat");
    const edit = rows.first().getByRole("button", { name: /nem szerkeszthető: nincs megjelenítési színe/ });
    await expect(edit).toBeDisabled();
  });

  await test.step("the actions stay visible at the end of the list", async () => {
    await rows.last().scrollIntoViewIfNeeded();
    await expect(rows.last()).toBeInViewport();
    await expect(paint.getByRole("button", { name: "Festék hozzáadása" })).toBeInViewport({ ratio: 1 });
    await expect(paint.getByRole("button", { name: "Importálás katalógusból" })).toBeInViewport({ ratio: 1 });
    await expect(paint.getByLabel("Festékek szűrése")).toBeInViewport({ ratio: 1 });
  });

  await test.step("the filter narrows the list and reports the matches", async () => {
    const filter = paint.getByLabel("Festékek szűrése");
    await filter.fill("pb29");
    const matches = await rows.count();
    expect(matches).toBeGreaterThan(0);
    expect(matches).toBeLessThan(36);
    for (const text of await rows.allTextContents()) expect(text).toContain("PB29");
    await expect(paint.locator("[data-ui=paint-count]")).toHaveText(`Festékek: ${matches} / 36`);

    await filter.fill("nincs ilyen festék");
    await expect(rows).toHaveCount(0);
    await expect(paint.getByText("Egy festék sem felel meg ennek: „nincs ilyen festék”.")).toBeVisible();
    await paint.getByRole("button", { name: "Szűrő törlése" }).click();
    await expect(filter).toHaveValue("");
    await expect(rows).toHaveCount(36);
  });
});

test("the paint form opens on demand, keeps a draft and reveals optical data when needed", async ({ page }) => {
  await createProject(page, "Festékűrlap");
  await openStep(page, "paint");
  const paint = stepPanel(page, "paint");
  const form = paintForm(page);
  await addPaint(page, { manufacturer: "Műhely", name: "Fehér", code: "PW6", hex: "#FFFFFF" });
  await expect(paint.locator("[data-ui=step-status]")).toContainText("A festék bekerült a helyi készletbe.");

  const add = paint.locator("[data-action=add-paint]");
  await test.step("a draft survives closing the form, and focus returns to the opener", async () => {
    await add.click();
    await expect(form.getByLabel("Gyártó")).toBeFocused();
    await expect(form.getByLabel("Reflexiós értékek (380–780 nm, 10 nm-es lépés)")).toBeHidden();
    await form.getByLabel("Szín neve").fill("Vázlat");
    await page.getByRole("button", { name: "Bezárás" }).click();
    await expect(form).toBeHidden();
    await expect(add).toBeFocused();
    await add.click();
    await expect(form.getByLabel("Szín neve")).toHaveValue("Vázlat");
    await page.keyboard.press("Escape");
    await expect(form).toBeHidden();
    await expect(add).toBeFocused();
  });

  await test.step("the draft also survives a visit to another step", async () => {
    await openStep(page, "tone");
    await openStep(page, "paint");
    await add.click();
    await expect(form.getByLabel("Szín neve")).toHaveValue("Vázlat");
    await form.getByRole("button", { name: "Mégse" }).click();
  });

  const edit = paint.getByRole("button", { name: "Szerkesztés: Fehér" });
  await test.step("editing opens the form with the paint's values", async () => {
    await edit.click();
    await expect(page.getByRole("dialog", { name: "Festék adatainak szerkesztése" })).toBeVisible();
    await expect(form.getByLabel("Gyártó")).toHaveValue("Műhely");
    await expect(form.getByLabel("Szín neve")).toHaveValue("Fehér");
    await expect(form.getByLabel("Pigment- vagy termékkód")).toHaveValue("PW6");
    await expect(form.getByLabel("Adatforrás vagy mérési hivatkozás")).toBeHidden();
  });

  await test.step("malformed samples open the advanced fields with the message beside them", async () => {
    const samples = form.getByLabel("Reflexiós értékek (380–780 nm, 10 nm-es lépés)");
    await form.locator("summary").filter({ hasText: "Opcionális spektrális optikai adatok" }).click();
    await samples.fill("0.5, nem szám");
    await form.locator("summary").filter({ hasText: "Opcionális spektrális optikai adatok" }).click();
    await expect(samples).toBeHidden();
    await form.getByRole("button", { name: "Festék mentése" }).click();
    await expect(samples).toBeVisible();
    await expect(samples).toHaveAttribute("aria-invalid", "true");
    const messageId = await samples.getAttribute("aria-describedby");
    await expect(page.locator(`[id="${messageId}"]`)).toContainText("Pontosan 41");
    await expect(form).toBeVisible();
  });

  await test.step("valid optical data is saved and opens the advanced fields next time", async () => {
    await form.getByLabel("Adatforrás vagy mérési hivatkozás").fill("Test instrument reading");
    await form.getByLabel("Reflexiós értékek (380–780 nm, 10 nm-es lépés)")
      .fill(Array<string>(41).fill("0.5").join(", "));
    await form.getByLabel(
      "Megerősítem, hogy ezek egy optikailag vastag, homogén festékréteg diffúz reflexiós értékei.",
    ).check();
    await form.getByRole("button", { name: "Festék mentése" }).click();
    await expect(form).toBeHidden();
    await expect(paint.locator("[data-ui=step-status]")).toContainText("A festék adatai elmentve.");
    await expect(edit).toBeFocused();
    await expect(paint.locator("[data-ui=paint-row]").filter({ hasText: "Műhely · Fehér" }))
      .toContainText("spektrális adat");

    await edit.click();
    await expect(form.getByLabel("Adatforrás vagy mérési hivatkozás")).toHaveValue("Test instrument reading");
    await expect(form.getByLabel("Adatforrás vagy mérési hivatkozás")).toBeVisible();
    await page.keyboard.press("Escape");
  });
});

test("edits the local paint inventory, saves mixing notes, and estimates consumption", async ({ page }) => {
  await createProject(page, "Festéktervezés");
  await uploadImage(page, 0, "festek-terv.png", await fourColourPng(page));
  await makePalette(page, 4);
  await openStep(page, "paint");
  const paint = stepPanel(page, "paint");
  const form = paintForm(page);
  const detail = paint.locator("[data-ui=mixing-detail]");
  const mixingList = paint.locator("[data-ui=mixing-list] button");

  await addPaint(page, { manufacturer: "Műhely", name: "Fekete", code: "PBk7", hex: "#000000" });
  await addPaint(page, { manufacturer: "Műhely", name: "Fehér", code: "PW6", hex: "#FFFFFF" });
  await paint.getByRole("button", { name: "Szerkesztés: Fehér" }).click();
  await form.locator("summary").filter({ hasText: "Opcionális spektrális optikai adatok" }).click();
  await form.getByLabel("Adatforrás vagy mérési hivatkozás").fill("Test instrument reading");
  await form.getByLabel("Reflexiós értékek (380–780 nm, 10 nm-es lépés)")
    .fill(Array<string>(41).fill("0.5").join(", "));
  await form.getByLabel(
    "Megerősítem, hogy ezek egy optikailag vastag, homogén festékréteg diffúz reflexiós értékei.",
  ).check();
  await form.getByRole("button", { name: "Festék mentése" }).click();
  await expect(paint.locator("[data-ui=step-status]")).toContainText("A festék adatai elmentve.");

  await test.step("the views are peers: one is shown, arrow keys move between them", async () => {
    const tabs = paint.getByRole("tab");
    await expect(tabs).toHaveText(["Készlet", "Keverés", "Mennyiségek"]);
    await expect(paint.getByRole("tabpanel")).toHaveCount(1);
    await tabs.first().focus();
    await page.keyboard.press("ArrowRight");
    await expect(tabs.nth(1)).toBeFocused();
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
    await expect(paint.locator("[data-ui=mixing]")).toBeVisible();
    await expect(paint.locator("[data-ui=paint-list]")).toBeHidden();
    await page.keyboard.press("End");
    await expect(tabs.nth(2)).toHaveAttribute("aria-selected", "true");
    await expect(paint.locator("[data-ui=quantities]")).toBeVisible();
    await page.keyboard.press("ArrowRight");
    await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("ArrowLeft");
    await expect(tabs.nth(2)).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Home");
    await expect(tabs.first()).toBeFocused();
    await expect(paint.locator("[data-ui=paint-list]")).toBeVisible();
  });

  await test.step("without an amount each table is replaced by a request for it", async () => {
    await openPaintView(page, "Mennyiségek");
    await expect(paint.getByRole("table")).toHaveCount(0);
    await expect(paint.getByText(/nullánál nagyobb teljes festékmennyiséget/)).toHaveCount(2);
    await expect(paint.getByRole("heading", { name: "Palettaszínenkénti mennyiség" })).toBeVisible();
    await expect(paint.getByRole("heading", { name: "Festékenkénti összesített mennyiség" })).toBeVisible();
    await page.getByLabel("Teljes tervezett festékmennyiség").fill("10");
    await expect(paint.getByRole("table")).toHaveCount(2);
  });

  await test.step("the mixing detail follows the selected color and names its model and sources", async () => {
    await openPaintView(page, "Keverés");
    await expect(mixingList).toHaveCount(4);
    await expect(mixingList.first()).toHaveAttribute("aria-pressed", "true");
    await expect(detail.getByRole("heading")).toHaveText(/^1\. szín · #[0-9A-F]{6}$/);
    await expect(detail).toContainText("Javasolt keverék:");
    await expect(detail).toContainText("Becsült képernyőszín:");
    await expect(detail.getByText("RGB-eltérés:")).toHaveCount(1);
    await expect(detail.locator("[data-ui=mixing-model]")).toHaveText("RGB-tartalékmodell (képernyőszín-becslés)");
    await expect(paint.locator("[data-ui=mixing-method]")).toContainText("nem fizikai pigmentkeverés");

    await chooseOption(page, "Keverési modell", /Kubelka/);
    await expect(detail.getByText("CIEDE2000 ΔE00:")).toHaveCount(1);
    await expect(detail.locator("[data-ui=mixing-model]"))
      .toHaveText("Kubelka–Munk, egyállandós v1 (spektrális adat)");
    await expect(detail.getByText(/Optikai adatok eredete:.*Test instrument reading/)).toBeVisible();
    await expect(mixingList.first()).toContainText("Fehér");

    await mixingList.nth(3).click();
    await expect(mixingList.nth(3)).toHaveAttribute("aria-pressed", "true");
    await expect(mixingList.first()).toHaveAttribute("aria-pressed", "false");
    await expect(detail.getByRole("heading")).toHaveText(/^4\. szín · #[0-9A-F]{6}$/);
    await expect(detail.getByText("CIEDE2000 ΔE00:")).toHaveCount(1);
    await expect(page.getByLabel("Keverési jegyzet a 4. színhez")).toBeVisible();
    await mixingList.first().click();
  });

  await test.step("a physical estimate in millilitres asks for densities", async () => {
    await openPaintView(page, "Mennyiségek");
    await chooseOption(page, "Mennyiség egysége", "milliliter (ml)");
    await expect(paint.getByText(/A fizikai milliliteres bontáshoz minden receptbeli festék sűrűsége szükséges/))
      .toBeVisible();
    await expect(paint.getByRole("table")).toHaveCount(1);
    await chooseOption(page, "Mennyiség egysége", "gramm (g)");
    await openPaintView(page, "Keverés");
    await chooseOption(page, "Keverési modell", /RGB/);
  });

  const note = "Próbakeverés után szükség esetén kevés okkert adj hozzá.";
  await test.step("a note survives a visit to another view and is saved", async () => {
    await page.getByLabel("Keverési jegyzet a 1. színhez").fill(note);
    await openPaintView(page, "Mennyiségek");
    await openPaintView(page, "Keverés");
    await expect(page.getByLabel("Keverési jegyzet a 1. színhez")).toHaveValue(note);
    await expect(paint.locator("[data-ui=step-status]")).toContainText("A keverési jegyzetek automatikusan mentve.");
    await expect(detail.locator("[data-ui=note-saved]")).toHaveText("Helyben mentve");

    await page.reload();
    await openPaintView(page, "Keverés");
    await expect(mixingList).toHaveCount(4);
    await expect(page.getByLabel("Keverési jegyzet a 1. színhez")).toHaveValue(note);
    await page.getByRole("button", { name: "Jegyzet mentése: 1. szín" }).click();
    await expect(paint.locator("[data-ui=step-status]")).toContainText("1. szín keverési jegyzete helyben elmentve.");
    await mixingList.nth(1).click();
    await expect(page.getByLabel("Keverési jegyzet a 2. színhez")).toHaveValue("");
    await expect(detail.locator("[data-ui=note-saved]")).toHaveCount(0);
    await mixingList.first().click();
    await expect(page.getByLabel("Keverési jegyzet a 1. színhez")).toHaveValue(note);
  });

  await test.step("the tables state the unit once and follow the amount", async () => {
    await openPaintView(page, "Mennyiségek");
    const amount = page.getByLabel("Teljes tervezett festékmennyiség");
    await amount.fill("0");
    await expect(amount).toHaveAttribute("aria-invalid", "true");
    await expect(paint.getByText(/nullánál nagyobb teljes festékmennyiséget/)).toHaveCount(3);
    await expect(paint.getByRole("table")).toHaveCount(0);

    await amount.fill("100");
    const tables = paint.getByRole("table");
    await expect(tables.nth(0).locator("tbody tr")).toHaveCount(4);
    await expect(tables.nth(1).locator("tbody tr")).toHaveCount(2);
    await expect(tables.nth(0).getByRole("columnheader", { name: "Becsült mennyiség (g)" })).toBeVisible();
    await expect(tables.nth(0).locator("tbody")).not.toContainText(" g");
    await expect(paint.locator("[data-ui=quantities]").getByRole("status").filter({ hasText: "közelítés" }))
      .toBeVisible();
    await chooseOption(page, "Mennyiség egysége", "milliliter (ml)");
    await expect(tables.nth(0).getByRole("columnheader", { name: "Becsült mennyiség (ml)" })).toBeVisible();
  });

  await test.step("a renamed paint is kept after a reload and a new palette", async () => {
    await openPaintView(page, "Készlet");
    await paint.getByRole("button", { name: "Szerkesztés: Fehér" }).click();
    await form.getByLabel("Szín neve").fill("Titánfehér");
    await form.getByRole("button", { name: "Festék mentése" }).click();
    await expect(paint.locator("[data-ui=paint-list]").getByText("Műhely · Titánfehér", { exact: true }))
      .toBeVisible();
    await page.reload();
    await expect(paint.locator("[data-ui=paint-list]").getByText("Műhely · Titánfehér", { exact: true }))
      .toBeVisible();

    await makePalette(page, 4);
    await openStep(page, "paint");
    await openPaintView(page, "Keverés");
    await expect(page.getByLabel("Keverési jegyzet a 1. színhez")).toHaveValue(note);
    await openPaintView(page, "Készlet");
    await expect(paint.locator("[data-ui=paint-list]").getByText("Műhely · Titánfehér", { exact: true }))
      .toBeVisible();
  });
});
