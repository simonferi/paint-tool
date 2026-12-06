import { describe, expect, it } from "vitest";
import type { PaintColor } from "../../domain";
import { filterPaints } from "./filterPaints";

function paint(manufacturer: string, name: string, pigmentCode: string): PaintColor {
  return {
    id: `${manufacturer}-${name}`,
    schemaVersion: 2,
    projectId: "project",
    manufacturer,
    name,
    pigmentCode,
    hex: "#336699",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  } as PaintColor;
}

const ultramarine = paint("Atelier", "Ultramarine", "PB29");
const ochre = paint("Workshop", "Yellow ochre", "PY43");
const white = paint("Workshop", "Titanium white", "");
const paints = [ultramarine, ochre, white];

describe("filterPaints", () => {
  it("keeps every paint for an empty query", () => {
    expect(filterPaints(paints, "")).toEqual(paints);
    expect(filterPaints(paints, "   ")).toEqual(paints);
  });

  it("matches the manufacturer", () => {
    expect(filterPaints(paints, "Workshop")).toEqual([ochre, white]);
  });

  it("matches the name", () => {
    expect(filterPaints(paints, "ochre")).toEqual([ochre]);
  });

  it("matches the pigment code", () => {
    expect(filterPaints(paints, "PB29")).toEqual([ultramarine]);
  });

  it("ignores letter case", () => {
    expect(filterPaints(paints, "pb29")).toEqual([ultramarine]);
    expect(filterPaints(paints, "TITANIUM")).toEqual([white]);
  });

  it("ignores spaces around the query", () => {
    expect(filterPaints(paints, "  PY43 ")).toEqual([ochre]);
  });

  it("returns nothing when no paint matches", () => {
    expect(filterPaints(paints, "cadmium")).toEqual([]);
  });
});
