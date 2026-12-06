import { expect, test } from "@playwright/test";

/** The strings of the shell that every step shows, in each language. */
const shell = {
  en: {
    navigation: "Workflow",
    steps: ["Images", "Composition", "Tone", "Palette and maps", "Paint planning"],
    eyebrow: "Step 1 of 5",
    state: "Not started",
    next: "Next: Composition",
    appearance: "Appearance",
    dark: "Dark",
  },
  sk: {
    navigation: "Postup práce",
    steps: ["Obrázky", "Kompozícia", "Tón", "Paleta a mapy", "Plánovanie farieb"],
    eyebrow: "Krok 1 z 5",
    state: "Nezačaté",
    next: "Ďalej: Kompozícia",
    appearance: "Vzhľad",
    dark: "Tmavý",
  },
  cs: {
    navigation: "Postup práce",
    steps: ["Obrázky", "Kompozice", "Tón", "Paleta a mapy", "Plánování barev"],
    eyebrow: "Krok 1 z 5",
    state: "Nezahájeno",
    next: "Dále: Kompozice",
    appearance: "Vzhled",
    dark: "Tmavý",
  },
  hu: {
    navigation: "Munkafolyamat",
    steps: ["Képek", "Kompozíció", "Tónus", "Paletta és térképek", "Festéktervezés"],
    eyebrow: "1. lépés / 5",
    state: "Nincs elkezdve",
    next: "Tovább: Kompozíció",
    appearance: "Megjelenés",
    dark: "Sötét",
  },
} as const;

test("defaults to English, remembers a selected language and translates the shell", async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("test-language-started")) {
      localStorage.removeItem("paint-tool-language");
      sessionStorage.setItem("test-language-started", "true");
      Object.defineProperty(navigator, "language", {
        configurable: true,
        value: "hu-HU",
      });
    }
  });
  await page.goto("/");

  await expect(page.locator("#language-select")).toHaveValue("en");
  await expect(page.getByRole("heading", { name: "Line & Tone" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Start with a project" })).toBeVisible();
  await expect(page.getByText("Local projects, composition guides and numbered palette maps.")).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "Appearance" }).getByRole("radio")).toHaveCount(3);
  await expect(page.getByRole("radiogroup", { name: "Appearance" }).getByRole("radio", { name: "System" }))
    .toBeChecked();

  await page.locator("#language-select").selectOption("cs");
  await expect(page.getByLabel("Jazyk")).toHaveValue("cs");
  await expect(page.getByRole("radiogroup", { name: "Vzhled" }).getByRole("radio", { name: "Tmavý" }))
    .toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("paint-tool-language"))).toBe("cs");
  await expect(page.getByRole("heading", { name: "Začněte projektem" })).toBeVisible();
  await page.getByLabel("Název projektu").fill("Test lokalizace");
  await page.getByRole("button", { name: "Vytvořit projekt" }).click();
  await expect(page.locator("#panel-images").getByRole("heading", { name: "Obrázky", exact: true })).toBeVisible();

  await page.reload();
  await expect(page.locator("#language-select")).toHaveValue("cs");
  await expect(page.locator("#panel-images").getByRole("heading", { name: "Obrázky", exact: true })).toBeVisible();

  for (const language of ["sk", "hu", "en", "cs"] as const) {
    const strings = shell[language];
    await page.locator("#language-select").selectOption(language);
    await expect(page.locator("html")).toHaveAttribute("lang", language);
    const navigation = page.getByRole("navigation", { name: strings.navigation });
    for (const [index, step] of strings.steps.entries()) {
      await expect(navigation.getByRole("link").nth(index)).toContainText(step);
    }
    await expect(navigation.getByRole("link").first()).toHaveAttribute("aria-current", "step");
    await expect(navigation.getByRole("link").first()).toContainText(strings.state);
    const panel = page.locator("#panel-images");
    await expect(panel.locator("[data-type-role=eyebrow]")).toHaveText(strings.eyebrow);
    await expect(panel.getByRole("heading", { name: strings.steps[0], exact: true })).toBeVisible();
    await expect(panel.getByRole("link", { name: strings.next })).toBeVisible();
    await expect(page.locator("[data-ui=project-button]")).toContainText("Test lokalizace");
    await expect(page.getByRole("radiogroup", { name: strings.appearance }).getByRole("radio", { name: strings.dark }))
      .toBeVisible();
  }
});
