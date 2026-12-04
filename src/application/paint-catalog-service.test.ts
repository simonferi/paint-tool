import { describe, expect, it } from "vitest";
import {
  loadBundledPaintCatalogs,
  paintColorsFromCatalog,
} from "./paint-catalog-service";
import type { ProjectId } from "../domain";

describe("paint catalog service", () => {
  it("loads bundled catalogs and converts compatible single-paint samples", () => {
    const catalog = loadBundledPaintCatalogs().find(({ manifest }) => manifest.catalogId === "synthetic-demo");
    if (!catalog) throw new Error("Expected the synthetic catalog fixture.");

    const result = paintColorsFromCatalog(
      catalog,
      "project-1" as ProjectId,
      "2026-01-01T00:00:00.000Z",
    );
    expect(result.skippedSamples).toEqual([]);
    expect(result.metadataOnlySamples).toEqual([]);
    expect(result.paints).toHaveLength(1);
    expect(result.paints[0]).toMatchObject({
      id: "catalog:synthetic-demo:1.0.0:example-paint-sample",
      manufacturer: "Example only",
      hex: "#808080",
      catalogRef: {
        catalogId: "synthetic-demo",
        catalogVersion: "1.0.0",
        sampleId: "example-paint-sample",
        license: "CC0-1.0",
      },
    });
    expect(result.paints[0].opticalData).toBeUndefined();
  });

  it("imports metadata-only samples without assigning optical data", () => {
    const catalog = loadBundledPaintCatalogs().find(({ manifest }) => manifest.catalogId === "synthetic-demo");
    if (!catalog) throw new Error("Expected the synthetic catalog fixture.");

    const metadataOnlyCatalog = {
      ...catalog,
      samples: catalog.samples.map(({ metadata }) => ({
        metadata: {
          ...metadata,
          measurement: undefined,
          spectrumFile: undefined,
          product: {
            ...metadata.product,
            displayHex: undefined,
          },
        },
      })),
    };
    const result = paintColorsFromCatalog(
      metadataOnlyCatalog,
      "project-1" as ProjectId,
      "2026-01-01T00:00:00.000Z",
    );

    expect(result.skippedSamples).toEqual([]);
    expect(result.metadataOnlySamples).toEqual(["example-paint-sample"]);
    expect(result.paints[0]).not.toHaveProperty("hex");
    expect(result.paints[0].opticalData).toBeUndefined();
  });

  it("loads the Graduate Oil set as 36 metadata-only paints", () => {
    const catalog = loadBundledPaintCatalogs().find(({ manifest }) =>
      manifest.catalogId === "daler-rowney-graduate-oil-36x22ml-set");
    if (!catalog) throw new Error("Expected the Graduate Oil catalog.");

    const result = paintColorsFromCatalog(
      catalog,
      "project-1" as ProjectId,
      "2026-01-01T00:00:00.000Z",
    );

    expect(catalog.samples).toHaveLength(36);
    expect(result.paints).toHaveLength(36);
    expect(result.metadataOnlySamples).toHaveLength(36);
    expect(result.skippedSamples).toEqual([]);
    expect(result.paints.every((paint) => paint.opticalData === undefined)).toBe(true);
    expect(result.paints.find((paint) => paint.name === "Lemon Yellow")).toMatchObject({
      pigmentCode: "PY3",
      catalogRef: {
        catalogId: "daler-rowney-graduate-oil-36x22ml-set",
        lightfastnessStars: 3,
      },
    });
  });
});
