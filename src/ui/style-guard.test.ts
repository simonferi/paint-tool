import { describe, expect, it } from "vitest";
import { findStyleViolations } from "./style-guard";

const sources = import.meta.glob<string>(
  ["../app/**/*.{ts,tsx}", "../features/**/*.{ts,tsx}", "../ui/**/*.{ts,tsx}"],
  { query: "?raw", import: "default", eager: true },
);

function rulesFor(path: string, source: string): string[] {
  return findStyleViolations(path, source).map((violation) => violation.rule);
}

describe("style guard", () => {
  it("reads the interface sources", () => {
    const paths = Object.keys(sources);
    expect(paths.length).toBeGreaterThan(20);
    expect(paths).toContain("../app/App.tsx");
    expect(paths.some((path) => path.startsWith("../features/"))).toBe(true);
    expect(paths).toContain("./Button.tsx");
  });

  it("finds no class name outside the design system in the interface sources", () => {
    const found = Object.entries(sources)
      .filter(([path]) => !path.includes(".test.") && !path.endsWith("style-guard.ts"))
      .flatMap(([path, source]) => {
        const relative = path.replace(/^\.\.\//, "").replace(/^\.\//, "ui/");
        return findStyleViolations(relative, source)
          .map((violation) => `${relative}:${violation.line} ${violation.rule}: ${violation.match}`);
      });
    expect(found).toEqual([]);
  });

  it.each([
    ["bg-white", "raw palette colour"],
    ["hover:text-stone-500", "raw palette colour"],
    ["border-emerald-700/40", "raw palette colour"],
    ["bg-[#fffef6]", "colour literal"],
    ["text-[rgb(0_0_0)]", "colour literal"],
    ["text-xl", "font size outside the type roles"],
    ["sm:text-[13px]", "font size outside the type roles"],
    ["shadow-lg", "shadow outside the three elevations"],
    ["shadow", "shadow outside the three elevations"],
    ["border-2", "outline heavier than 1 px"],
    ["border-b-[3px]", "outline heavier than 1 px"],
    ["border-ink", "outline in the text colour"],
    ["dark:bg-surface", "theme variant instead of a token"],
  ])("reports %s in a feature component", (className, rule) => {
    const source = `export const view = <div className="grid gap-2 ${className}" />;`;
    expect(rulesFor("features/palette/View.tsx", source)).toEqual([rule]);
  });

  it.each([
    "bg-surface text-muted border border-line-control",
    "shadow-surface shadow-message shadow-floating",
    "type-title text-ink text-center text-left",
    "border-x border-b border-line outline-2 outline-focus",
    "w-[26rem] max-w-[72ch] rounded-[14px] gap-[5px]",
  ])("accepts %s", (classNames) => {
    expect(rulesFor("features/palette/View.tsx", `const a = "${classNames}";`)).toEqual([]);
  });

  it("allows type sizes only where the type roles and controls are defined", () => {
    expect(rulesFor("ui/Tag.tsx", 'const a = "text-[12px]";')).toEqual([]);
    expect(rulesFor("app/App.tsx", 'const a = "text-[12px]";')).toEqual(["font size outside the type roles"]);
  });

  it("ignores comments and reports the line of a violation", () => {
    const source = [
      "// a resting shadow, text-xl in prose",
      "/* bg-white */",
      "const a = 1;",
      'const b = "bg-white";',
    ].join("\n");
    expect(findStyleViolations("features/x.tsx", source)).toEqual([
      { rule: "raw palette colour", match: "bg-white", line: 4 },
    ]);
  });
});
