/**
 * Finds class names that bypass the design system: colours that are not
 * tokens, type sizes outside the type roles, shadows outside the three
 * elevations and outlines heavier than the 1 px line.
 */

export type StyleViolation = {
  rule: string;
  match: string;
  line: number;
};

const colourProperties = "bg|text|border|ring|accent|outline|divide|fill|stroke|from|via|to|decoration|placeholder|caret";
const rawPalettes = "stone|emerald|amber|red|slate|zinc|gray|neutral|green|blue|yellow|orange|rose|teal|white|black";
const elevations = ["shadow-surface", "shadow-message", "shadow-floating"];

type Rule = {
  name: string;
  pattern: RegExp;
  /** Folders, relative to `src`, where the rule does not apply. */
  exceptIn?: string[];
  allows?: (className: string) => boolean;
};

const rules: Rule[] = [
  {
    name: "raw palette colour",
    pattern: new RegExp(`^(${colourProperties})-(${rawPalettes})(-\\d+)?(/\\d+)?$`),
  },
  { name: "colour literal", pattern: /\[(#[0-9a-f]{3,8}|(rgb|hsl|oklch)a?\()/i },
  {
    name: "font size outside the type roles",
    pattern: /^text-(xs|sm|base|lg|[2-9]?xl|\[\d[^\]]*\])$/,
    exceptIn: ["ui/"],
  },
  {
    name: "shadow outside the three elevations",
    pattern: /^(shadow|drop-shadow)(-.+)?$/,
    allows: (className) => elevations.includes(className),
  },
  { name: "outline heavier than 1 px", pattern: /^(border|divide)(-[xytrblse])?-(2|4|8|\[[^\]]+\])$/ },
  { name: "outline in the text colour", pattern: /^(border|divide)(-[xytrblse])?-ink$/ },
];

function withoutComments(source: string): string {
  // Comments are blanked rather than removed, so line numbers still match the file.
  return source.replace(/\/\*[\s\S]*?\*\/|(^|[^:])\/\/[^\n]*/g, (comment) => comment.replace(/[^\n]/g, " "));
}

/** Lists the class names in a source file that the design system does not allow. */
export function findStyleViolations(path: string, source: string): StyleViolation[] {
  const violations: StyleViolation[] = [];
  const text = withoutComments(source);
  const strings = text.matchAll(/"([^"\n]*)"|'([^'\n]*)'|`([^`]*)`/g);
  for (const string of strings) {
    const content = string[1] ?? string[2] ?? string[3] ?? "";
    let offset = (string.index ?? 0) + 1;
    for (const word of content.split(/(\s+)/)) {
      const line = text.slice(0, offset).split("\n").length;
      offset += word.length;
      if (word.trim() === "") continue;
      const parts = word.split(":");
      const className = (parts[parts.length - 1] ?? "").replace(/^!|!$/g, "");
      if (parts.length > 1 && parts.slice(0, -1).includes("dark")) {
        violations.push({ rule: "theme variant instead of a token", match: word, line });
      }
      for (const rule of rules) {
        if (rule.exceptIn?.some((folder) => path.startsWith(folder))) continue;
        if (!rule.pattern.test(className) || rule.allows?.(className)) continue;
        violations.push({ rule: rule.name, match: word, line });
      }
    }
  }
  return violations;
}
