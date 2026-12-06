import type { PaintColor } from "../../domain";

/**
 * The paints whose manufacturer, name or pigment code contains the query,
 * ignoring letter case. An empty query keeps every paint.
 */
export function filterPaints(paints: PaintColor[], query: string): PaintColor[] {
  const needle = query.trim().toLocaleLowerCase();
  if (needle === "") return paints;
  return paints.filter((paint) =>
    [paint.manufacturer, paint.name, paint.pigmentCode]
      .some((value) => value.toLocaleLowerCase().includes(needle)));
}
