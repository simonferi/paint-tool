import { expect, fillWorkspace, forEachView, openStep, openWithAppearance, test, themes } from "./fixtures";
import { installProbes } from "./probes";

for (const theme of themes) {
  test(`the ${theme} theme keeps the visual rules in every step and view`, async ({ page }) => {
    test.slow();
    // Colours are read as they settle, without waiting out hover and state transitions.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openWithAppearance(page, theme);
    await fillWorkspace(page, "Vizuális szabályok");
    await installProbes(page);

    const primaryActions: string[] = [];
    const surfaceCounts: number[] = [];
    const headings = { heading: 0, subheading: 0 };

    await forEachView(page, async (view) => {
      await page.mouse.move(0, 0);

      await test.step(`${view}: one accent-filled action at most`, async () => {
        const filled = await page.locator("main").evaluate((main) => {
          const accent = window.probes.token(main, "accent");
          return [...main.querySelectorAll("button, a")]
            .filter((control) => window.probes.shown(control))
            .filter((control) => getComputedStyle(control).backgroundColor === accent)
            .map((control) => window.probes.describe(control));
        });
        expect(filled.length, `${view}: ${filled.join(" | ")}`).toBeLessThanOrEqual(1);
        primaryActions.push(...filled);
      });

      await test.step(`${view}: sections are separate surfaces with an edge and a shadow`, async () => {
        const surfaces = await page.locator("[data-ui=surface]").evaluateAll((elements) => elements
          .filter((element) => window.probes.shown(element))
          .map((element) => {
            const style = getComputedStyle(element);
            const box = element.getBoundingClientRect();
            return {
              borderWidth: style.borderTopWidth,
              borderColour: style.borderTopColor,
              line: window.probes.token(element, "line"),
              shadow: style.boxShadow,
              fill: style.backgroundColor,
              sheet: window.probes.backgroundBehind(element),
              nested: element.parentElement?.closest("[data-ui=surface]") !== null,
              titles: element.querySelectorAll("[data-type-role=title]").length,
              top: box.top,
              bottom: box.bottom,
            };
          }));
        expect(surfaces.length, view).toBeGreaterThanOrEqual(1);
        surfaceCounts.push(surfaces.length);
        for (const surface of surfaces) {
          expect(surface.borderWidth, view).toBe("1px");
          expect(surface.borderColour, view).toBe(surface.line);
          expect(surface.shadow, view).not.toBe("none");
          expect(surface.fill, view).not.toBe(surface.sheet);
          expect(surface.nested, view).toBe(false);
          expect(surface.titles, view).toBeLessThanOrEqual(1);
        }
        const gaps = surfaces.slice(1).map((surface, index) => Math.round(surface.top - (surfaces[index]?.bottom ?? 0)));
        expect(gaps, view).toEqual(gaps.map(() => 32));
      });

      await test.step(`${view}: one view title above headings that descend to body text`, async () => {
        const type = await page.evaluate(() => {
          const shown = (selector: string) => [...document.querySelectorAll(selector)]
            .filter((element) => window.probes.shown(element));
          const sizes = (role: string) => shown(`main [data-type-role=${role}]`)
            .map((element) => Number.parseFloat(getComputedStyle(element).fontSize));
          const families = (role: string) => [...new Set(shown(`main [data-type-role=${role}]`)
            .map((element) => getComputedStyle(element).fontFamily.split(",")[0]?.replaceAll('"', "").trim()))];
          const subheading = shown("main [data-type-role=subheading]")[0];
          return {
            display: sizes("display"),
            heading: sizes("heading"),
            subheading: sizes("subheading"),
            body: Number.parseFloat(getComputedStyle(document.body).fontSize),
            bodyWeight: Number(getComputedStyle(document.body).fontWeight),
            subheadingWeight: subheading ? Number(getComputedStyle(subheading).fontWeight) : null,
            families: {
              display: families("display"),
              heading: families("heading"),
              subheading: families("subheading"),
            },
            eyebrows: shown("[data-type-role=eyebrow]").length,
            uppercase: shown("body *")
              .filter((element) => getComputedStyle(element).textTransform === "uppercase"
                && element.parentElement !== null
                && getComputedStyle(element.parentElement).textTransform !== "uppercase").length,
            smallest: Math.min(...shown("body *")
              .filter((element) => [...element.childNodes]
                .some((node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? "").trim() !== ""))
              .map((element) => Number.parseFloat(getComputedStyle(element).fontSize))),
          };
        });
        expect(type.display, view).toHaveLength(1);
        expect(type.families.display, view).toEqual(["Fraunces Variable"]);
        expect(type.eyebrows, view).toBe(1);
        expect(type.uppercase, view).toBe(1);
        expect(type.smallest, view).toBeGreaterThanOrEqual(12);
        const levels = [type.display, type.heading, type.subheading].filter((sizes) => sizes.length > 0);
        levels.slice(1).forEach((sizes, index) => {
          expect(Math.max(...sizes), view).toBeLessThan(Math.min(...(levels[index] ?? [])));
        });
        if (type.heading.length > 0) expect(type.families.heading, view).toEqual(["DM Sans Variable"]);
        if (type.subheading.length > 0) {
          expect(type.families.subheading, view).toEqual(["DM Sans Variable"]);
          // A subheading is as large as body text and is told apart by its weight.
          expect(Math.min(...type.subheading), view).toBeGreaterThanOrEqual(type.body);
          expect(type.subheadingWeight, view).toBeGreaterThan(type.bodyWeight);
        }
        headings.heading += type.heading.length;
        headings.subheading += type.subheading.length;
      });
    });

    await test.step("the views have their primary actions and their headings", async () => {
      expect(primaryActions.join(" | ")).toContain("Paletta készítése");
      expect(primaryActions.join(" | ")).toContain("Festék hozzáadása");
      expect(surfaceCounts).toHaveLength(7);
      expect(headings.heading).toBeGreaterThanOrEqual(2);
      expect(headings.subheading).toBeGreaterThanOrEqual(3);
    });

    await test.step("a dialog is titled in the display serif, below the view title", async () => {
      const titles = await page.evaluate(() => ({
        display: Math.min(...[...document.querySelectorAll("[data-type-role=display]")]
          .map((element) => Number.parseFloat(getComputedStyle(element).fontSize))),
        heading: Math.max(...[...document.querySelectorAll("[data-type-role=heading]")]
          .map((element) => Number.parseFloat(getComputedStyle(element).fontSize))),
        dialogs: [...document.querySelectorAll("dialog [data-type-role=title]")].map((element) => ({
          size: Number.parseFloat(getComputedStyle(element).fontSize),
          family: getComputedStyle(element).fontFamily.split(",")[0]?.replaceAll('"', "").trim(),
        })),
      }));
      expect(titles.dialogs.length).toBeGreaterThanOrEqual(3);
      for (const title of titles.dialogs) {
        expect(title.family).toBe("Fraunces Variable");
        expect(title.size).toBeLessThan(titles.display);
        expect(title.size).toBeGreaterThan(titles.heading);
      }
    });

    await test.step("flat fills: no gradient anywhere", async () => {
      const gradients = await page.evaluate(() => [...document.querySelectorAll("body, body *")]
        .filter((element) => ["", "::before", "::after"]
          .some((pseudo) => getComputedStyle(element, pseudo || null).backgroundImage.includes("gradient")))
        .map((element) => window.probes.describe(element)));
      expect(gradients).toEqual([]);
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
        "[data-ui=button]", "[data-ui=link-button]", "[data-ui=icon-button]", "[data-ui=input]", "[data-ui=select]",
        "[data-ui=switch]", "[data-ui=stepper]", "[data-ui=tag]", "[data-ui=segmented]", "[data-ui=swatch]",
        "[data-ui=option-row]", "[data-ui=disclosure]", "[data-ui=tabs] [role=tablist]", "[role=tab]",
        "[data-ui=paint-row]", "[data-ui=inventory-toolbar]", "dialog",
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
      expect(report.count).toBeGreaterThan(60);
      expect(report.problems).toEqual([]);
    });

    await test.step("a focused slider shows the ring around its thumb", async () => {
      await openStep(page, "composition");
      await page.locator("#panel-composition summary").filter({ hasText: "Keret finomhangolása" }).click();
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
