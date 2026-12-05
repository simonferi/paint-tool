/**
 * Whether a file matches an `accept` list of MIME types ("image/png"), MIME
 * wildcards ("image/*") and file extensions (".png"). A file whose type the
 * platform could not tell is matched by its extension.
 */
export function acceptsFile(file: Pick<File, "name" | "type">, accept: string): boolean {
  const rules = accept.split(",").map((rule) => rule.trim().toLowerCase()).filter(Boolean);
  if (rules.length === 0) return true;
  const type = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  return rules.some((rule) => {
    if (rule.startsWith(".")) return name.endsWith(rule);
    if (rule.endsWith("/*")) return type.startsWith(rule.slice(0, -1));
    return type === rule;
  });
}
