import {
  hexFromReflectance,
  paintCatalogManifestSchema,
  paintCatalogSampleSchema,
  paintOpticalDataSchema,
  parsePaintCatalog,
  type PaintCatalog,
  type PaintCatalogSample,
} from "../domain";
import type { PaintColor } from "../domain";
import type { ProjectId } from "../domain";

const catalogFiles = import.meta.glob<string>("../../data/paint-catalogs/**/*.{json,csv}", {
  eager: true,
  query: "?raw",
  import: "default",
});
const catalogRoot = "../../data/paint-catalogs/";

function readCatalogFiles(manifestPath: string) {
  const manifestText = catalogFiles[manifestPath];
  if (!manifestText) throw new Error(`Missing catalog manifest: ${manifestPath}`);
  const manifestInput: unknown = JSON.parse(manifestText);
  const manifest = paintCatalogManifestSchema.parse(manifestInput);
  const catalogDirectory = manifestPath.slice(catalogRoot.length).replace(/manifest\.json$/, "");
  const sampleFiles: Record<string, unknown> = {};
  const spectraFiles: Record<string, string> = {};

  for (const samplePath of manifest.sampleFiles) {
    const sampleText = catalogFiles[`${catalogRoot}${catalogDirectory}${samplePath}`];
    if (!sampleText) throw new Error(`Missing catalog sample: ${samplePath}`);
    const sampleInput: unknown = JSON.parse(sampleText);
    sampleFiles[samplePath] = sampleInput;
    const sample = paintCatalogSampleSchema.parse(sampleInput);
    if (sample.spectrumFile !== undefined) {
      const spectrumText = catalogFiles[`${catalogRoot}${catalogDirectory}${sample.spectrumFile}`];
      if (spectrumText === undefined) throw new Error(`Missing spectrum file: ${sample.spectrumFile}`);
      spectraFiles[sample.spectrumFile] = spectrumText;
    }
  }

  return { manifest: manifestInput, sampleFiles, spectraFiles };
}

export function loadBundledPaintCatalogs(): PaintCatalog[] {
  return Object.keys(catalogFiles)
    .filter((path) => path.endsWith("/manifest.json"))
    .sort()
    .map((manifestPath) => parsePaintCatalog(readCatalogFiles(manifestPath)));
}

function opticalProvenance(sample: PaintCatalogSample): "measured" | "manufacturer" | "estimated" {
  if (sample.provenance === "manufacturer") return "manufacturer";
  if (sample.provenance === "measured") return "measured";
  return "estimated";
}

function catalogSource(sample: PaintCatalogSample, catalog: PaintCatalog): string {
  const sourceUrl = catalog.manifest.source.url
    ?? (catalog.manifest.source.doi ? `https://doi.org/${catalog.manifest.source.doi}` : undefined);
  const source = `${catalog.manifest.source.title} · ${catalog.manifest.catalogId} v${catalog.manifest.catalogVersion}`;
  return sourceUrl ? `${source} · ${sourceUrl}`.slice(0, 300) : source;
}

function opticalDataFromSample(
  sample: { metadata: PaintCatalogSample; spectrum?: ReadonlyArray<{ reflectance: number }> },
  catalog: PaintCatalog,
) {
  if (sample.metadata.provenance !== "measured" && sample.metadata.provenance !== "manufacturer") {
    return undefined;
  }
  const { measurement } = sample.metadata;
  if (!measurement || !sample.spectrum) return undefined;
  if (
    measurement.wavelengthStartNm !== 380
    || measurement.wavelengthEndNm !== 780
    || measurement.wavelengthIntervalNm !== 10
    || sample.spectrum.length !== 41
  ) {
    return undefined;
  }

  const parsed = paintOpticalDataSchema.safeParse({
    schemaVersion: 1,
    provenance: opticalProvenance(sample.metadata),
    source: catalogSource(sample.metadata, catalog),
    wavelengthStartNm: 380,
    wavelengthIntervalNm: 10,
    measurementCondition: "diffuse-infinite-layer",
    reflectance: sample.spectrum.map(({ reflectance }) => reflectance),
  });
  return parsed.success ? parsed.data : undefined;
}

export type CatalogImportResult = {
  paints: PaintColor[];
  skippedSamples: string[];
  metadataOnlySamples: string[];
};

export function paintColorsFromCatalog(
  catalog: PaintCatalog,
  projectId: ProjectId,
  timestamp: string,
): CatalogImportResult {
  const skippedSamples: string[] = [];
  const metadataOnlySamples: string[] = [];
  const paints = catalog.samples.flatMap(({ metadata, spectrum }) => {
    if (metadata.application.type !== "single-paint") {
      skippedSamples.push(`${metadata.sampleId}: mixture samples are not imported as inventory paints`);
      return [];
    }

    const opticalData = opticalDataFromSample({ metadata, spectrum }, catalog);
    const hex = metadata.product.displayHex
      ?? (opticalData ? hexFromReflectance(opticalData.reflectance) : undefined);
    if (!hex) metadataOnlySamples.push(metadata.sampleId);

    return [{
      id: `catalog:${catalog.manifest.catalogId}:${catalog.manifest.catalogVersion}:${metadata.sampleId}`,
      schemaVersion: 2 as const,
      projectId,
      manufacturer: metadata.product.manufacturer,
      name: metadata.product.name,
      pigmentCode: metadata.product.productCode ?? metadata.product.pigmentCodes.join(", "),
      ...(hex ? { hex } : {}),
      opticalData,
      densityGPerMl: metadata.product.densityGPerMl,
      catalogRef: {
        catalogId: catalog.manifest.catalogId,
        catalogVersion: catalog.manifest.catalogVersion,
        sampleId: metadata.sampleId,
        sourceTitle: catalog.manifest.source.title,
        ...(catalog.manifest.source.url ? { sourceUrl: catalog.manifest.source.url } : {}),
        license: catalog.manifest.source.license,
        pigmentCodes: metadata.product.pigmentCodes,
        ...(metadata.product.lightfastnessStars !== undefined
          ? { lightfastnessStars: metadata.product.lightfastnessStars }
          : {}),
      },
      createdAt: timestamp,
      updatedAt: timestamp,
    } satisfies PaintColor];
  });

  return { paints, skippedSamples, metadataOnlySamples };
}
