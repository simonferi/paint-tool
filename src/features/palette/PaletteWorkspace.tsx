import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Download } from "lucide-react";
import {
  Button,
  Field,
  Heading,
  Mount,
  SectionHeader,
  Segmented,
  Select,
  StatusMessage,
  Surface,
  Swatch,
  Switch,
} from "../../ui";
import type {
  AssetRole,
  CompositionPlan,
  PaletteExtraction,
  PaletteSize,
  Project,
  ProjectAsset,
  ProjectWorkspace,
} from "../../domain";
import { assetRevision } from "../../domain";
import type { ImageProcessingClient, ProcessingProgress } from "../../image-processing/client";
import { assetStorage, paletteRepository } from "../../storage";
import { getActiveFrameBounds, getCompositionCropKey } from "../composition/geometry";
import { PaintPlanningWorkspace } from "../paint-planning/PaintPlanningWorkspace";
import { drawPaletteMap, renderPaletteMapBlob } from "./palette-map";

const paletteSizes: PaletteSize[] = [4, 5, 6, 8, 10];
const progressKeys = {
  decode: "progress.decode",
  sample: "progress.sample",
  analyze: "progress.analyze",
  quantize: "progress.quantize",
  map: "progress.map",
  transform: "progress.transform",
} as const satisfies Record<ProcessingProgress["stage"], string>;

function percentage(part: number, total: number, locale: string) {
  return `${((part / total) * 100).toLocaleString(locale, {
    maximumFractionDigits: 1,
  })}%`;
}

function PaletteCanvas({
  palette,
  composition,
  label,
  colorNumber,
  showContours,
  downloadFilename,
  downloadLabel,
  onDownloadError,
}: {
  palette: PaletteExtraction;
  composition: CompositionPlan;
  label: string;
  colorNumber?: number;
  showContours: boolean;
  downloadFilename: string;
  downloadLabel: string;
  onDownloadError: (message: string) => void;
}) {
  const { t } = useTranslation();
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) {
      drawPaletteMap(canvas, palette, composition, colorNumber, showContours);
    }
  }, [colorNumber, composition, palette, showContours]);

  function handleDownload() {
    const canvas = canvasRef.current;
    if (!canvas) {
      onDownloadError(t("palette.canvasUnavailable"));
      return;
    }

    try {
      canvas.toBlob((blob) => {
        if (!blob) {
          onDownloadError(t("palette.pngUnsupported"));
          return;
        }

        let url: string | null = null;
        try {
          url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          link.download = downloadFilename;
          document.body.append(link);
          link.click();
          link.remove();
          window.setTimeout(() => {
            if (url) URL.revokeObjectURL(url);
          }, 1000);
        } catch (downloadError: unknown) {
          if (url) URL.revokeObjectURL(url);
          onDownloadError(downloadError instanceof Error
            ? t("palette.pngDownloadError", { details: downloadError.message })
            : t("palette.pngDownloadFailed"));
        }
      }, "image/png");
    } catch (downloadError: unknown) {
      onDownloadError(downloadError instanceof Error
        ? t("palette.pngExportError", { details: downloadError.message })
        : t("palette.pngExportFailed"));
    }
  }

  return (
    <>
      <Mount className="grid place-items-center p-3">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={label}
          className="block h-auto max-h-80 w-full object-contain"
        />
      </Mount>
      <div className="flex justify-end">
        <Button icon={Download} onClick={handleDownload} aria-label={downloadLabel}>
          {t("palette.download")}
        </Button>
      </div>
    </>
  );
}

export function PaletteWorkspace({
  project,
  assets,
  composition,
  client,
  preferences,
  onPreferencesChange,
  paintPreferences,
  onPaintPreferencesChange,
}: {
  project: Project;
  assets: ProjectAsset[];
  composition: CompositionPlan;
  client: ImageProcessingClient | null;
  preferences: ProjectWorkspace["palette"];
  onPreferencesChange: (update: Partial<ProjectWorkspace["palette"]>) => void;
  paintPreferences: ProjectWorkspace["paint"];
  onPaintPreferencesChange: (update: Partial<ProjectWorkspace["paint"]>) => void;
}) {
  const { t, i18n } = useTranslation();
  const { sourceRole, requestedColors, showContours } = preferences;
  const [palette, setPalette] = useState<PaletteExtraction | null>(null);
  const [status, setStatus] = useState("");
  const [persistenceStatus, setPersistenceStatus] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const taskRef = useRef<ReturnType<ImageProcessingClient["startPaletteExtraction"]> | null>(null);
  const generationRef = useRef(0);
  const mapSaveGenerationRef = useRef(0);
  const storageProject = useMemo(
    () => ({ id: project.id, storage: project.storage }),
    [project.id, project.storage],
  );
  const activeAreaKey = getCompositionCropKey(composition);
  const selectedAsset = assets.find((asset) => asset.role === sourceRole);

  useEffect(() => () => {
    generationRef.current += 1;
    taskRef.current?.cancel();
  }, []);

  useEffect(() => {
    let active = true;
    const generation = generationRef.current;
    setPalette(null);
    setStatus("");
    paletteRepository.listForProject(storageProject.id)
      .then((records) => {
        if (!active || generationRef.current !== generation) return;
        const latest = records.find((record) => assets.some((asset) => (
          asset.id === record.assetId
          && assetRevision(asset) === record.assetRevision
          && record.palette.activeAreaKey === activeAreaKey
        )));
        const hasPaletteForCurrentAssets = records.some((record) => assets.some((asset) => (
          asset.id === record.assetId
          && assetRevision(asset) === record.assetRevision
        )));
        if (!latest) {
          if (hasPaletteForCurrentAssets) setStatus(t("palette.activeAreaChanged"));
          return;
        }
        onPreferencesChange({
          sourceRole: latest.sourceRole,
          requestedColors: latest.requestedColors,
        });
        setPalette(latest.palette);
        setStatus(t("palette.loaded", { count: latest.palette.colors.length }));
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(loadError instanceof Error
            ? t("palette.loadError", { details: loadError.message })
            : t("palette.loadError"));
        }
      });
    return () => {
      active = false;
    };
  }, [activeAreaKey, assets, onPreferencesChange, storageProject.id, t]);

  useEffect(() => {
    const currentPalette = palette;
    if (!currentPalette) return;
    const generation = mapSaveGenerationRef.current + 1;
    mapSaveGenerationRef.current = generation;
    let active = true;

    async function saveMaps(paletteToSave: PaletteExtraction) {
      if (storageProject.storage.mode !== "filesystem") {
        setPersistenceStatus(t("palette.localOnly"));
        return;
      }

      try {
        const prefix = `${sourceRole}-`;
        const suffix = `-${String(paletteToSave.requestedColors).padStart(2, "0")}.png`;
        const files = await Promise.all([
          renderPaletteMapBlob(paletteToSave, composition, undefined, showContours)
            .then((blob) => ({
              name: `${prefix}szamozott-szinpaletta${suffix}`,
              blob,
            })),
          ...paletteToSave.colors.map((color) => renderPaletteMapBlob(
            paletteToSave,
            composition,
            color.number,
            showContours,
          ).then((blob) => ({
            name: `${prefix}palettaszin-${String(color.number).padStart(2, "0")}-${color.hex.slice(1)}${suffix}`,
            blob,
          }))),
        ]);
        if (!active || mapSaveGenerationRef.current !== generation) return;
        const saved = await assetStorage.savePaletteMaps(storageProject, files);
        if (!active || mapSaveGenerationRef.current !== generation) return;
        setError(null);
        setPersistenceStatus(saved
          ? t("palette.mapsSaved", { count: files.length })
          : t("palette.noFolder"));
      } catch (saveError: unknown) {
        if (!active || mapSaveGenerationRef.current !== generation) return;
        setError(saveError instanceof Error
          ? t("palette.mapsError", { details: saveError.message })
          : t("palette.mapsFailed"));
      }
    }

    void saveMaps(currentPalette);
    return () => {
      active = false;
    };
  }, [composition, palette, showContours, sourceRole, storageProject, t]);

  function clearPalette() {
    setPalette(null);
    setStatus("");
    setPersistenceStatus("");
    setError(null);
  }

  async function handleExtractPalette() {
    if (!selectedAsset) {
      setError(t("palette.uploadRequired"));
      return;
    }
    if (!client) {
      setError(t("palette.notReady"));
      return;
    }

    const generation = generationRef.current + 1;
    generationRef.current = generation;
    setPalette(null);
    setError(null);
    setBusy(true);
    setStatus(t("palette.starting"));

    try {
      const source = await assetStorage.readAsset(storageProject, selectedAsset);
      if (!source) {
        throw new Error(t("palette.missingSource"));
      }
      if (generationRef.current !== generation) return;

      const task = client.startPaletteExtraction(
        {
          assetId: selectedAsset.id,
          assetRevision: assetRevision(selectedAsset),
          source,
        },
        requestedColors,
        selectedAsset.width && selectedAsset.height
          ? getActiveFrameBounds(selectedAsset.width, selectedAsset.height, composition)
          : { x: 0, y: 0, width: 1, height: 1 },
        activeAreaKey,
        (progress) => {
          if (generationRef.current === generation) {
            const label = t(progressKeys[progress.stage]);
            setStatus(progress.total > 0
              ? `${label} · ${progress.completed}/${progress.total}`
              : label);
          }
        },
      );
      taskRef.current = task;
      const result = await task.result;
      if (generationRef.current !== generation) return;
      setPalette(result);
      setStatus(t("palette.created", { count: result.colors.length }));
      setPersistenceStatus(t("palette.saving"));
      await paletteRepository.save(storageProject.id, sourceRole, result);
      if (generationRef.current !== generation) return;
      setPersistenceStatus(t("palette.saved"));
    } catch (paletteError: unknown) {
      if (generationRef.current === generation) {
        setError(paletteError instanceof Error
          ? paletteError.message
          : t("palette.createError"));
        setStatus("");
      }
    } finally {
      if (generationRef.current === generation) {
        taskRef.current = null;
        setBusy(false);
        setPersistenceStatus("");
      }
    }
  }

  function handleSourceChange(role: AssetRole) {
    onPreferencesChange({ sourceRole: role });
    clearPalette();
  }

  function handlePaletteSizeChange(size: PaletteSize) {
    onPreferencesChange({ requestedColors: size });
    clearPalette();
  }

  const hasAsset = (role: AssetRole) => assets.some((asset) => asset.role === role);
  const colorShare = (pixelCount: number) => (
    <>
      {percentage(pixelCount, (palette?.width ?? 1) * (palette?.height ?? 1), i18n.language)}
      {" · "}{pixelCount.toLocaleString(i18n.language)} {t("palette.pixels")}
    </>
  );

  return (
    <>
      <Surface id="step-palette" aria-labelledby="palette-heading">
        <SectionHeader
          id="palette-heading"
          title={t("palette.heading")}
          description={t("palette.description")}
        />

        <div className="mt-6 flex flex-wrap items-end gap-x-6 gap-y-4">
          <Segmented
            label={t("palette.source")}
            value={sourceRole}
            disabled={busy}
            options={[
              { value: "reference", label: t("roles.reference"), disabled: !hasAsset("reference") },
              { value: "artwork", label: t("roles.artwork"), disabled: !hasAsset("artwork") },
            ]}
            onChange={handleSourceChange}
          />
          <Field label={t("palette.colors")} className="w-[190px] max-w-full">
            <Select
              value={requestedColors}
              onChange={(event) => handlePaletteSizeChange(Number(event.target.value) as PaletteSize)}
              disabled={busy}
            >
              {paletteSizes.map((size) => (
                <option key={size} value={size}>{t("palette.colorCount", { count: size })}</option>
              ))}
            </Select>
          </Field>
          <Button
            variant="primary"
            onClick={() => void handleExtractPalette()}
            disabled={!selectedAsset || !client}
            busy={busy}
          >
            {busy ? t("palette.making") : t("palette.make")}
          </Button>
        </div>

        <div className="mt-4 grid gap-2">
          {!selectedAsset && <StatusMessage kind="warning">{t("palette.uploadRequired")}</StatusMessage>}
          {error && <StatusMessage kind="failure">{error}</StatusMessage>}
          <StatusMessage>{status}</StatusMessage>
          {persistenceStatus && <StatusMessage>{persistenceStatus}</StatusMessage>}
        </div>

        {palette && (
          <div className="mt-6 grid gap-6 border-t border-line pt-5">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
              <p className="type-meta max-w-[64ch] text-muted">{t("palette.sizeHelp")}</p>
              <Switch
                label={t("palette.showContours")}
                checked={showContours}
                onChange={(checked) => onPreferencesChange({ showContours: checked })}
              />
            </div>

            <ol className="grid gap-x-6 border-t border-line sm:grid-cols-2 lg:grid-cols-3">
              {palette.colors.map((color) => (
                <li key={color.number} className="flex min-w-0 items-center gap-3 border-b border-line py-2">
                  <Swatch size="lg" color={color.hex} />
                  <span className="min-w-0 tabular-nums">
                    <strong className="block font-semibold">{color.number} · {color.hex}</strong>
                    <span className="type-meta text-muted">{colorShare(color.pixelCount)}</span>
                  </span>
                </li>
              ))}
            </ol>

            <figure className="grid min-w-0 gap-3">
              <figcaption>
                <Heading level={3}>{t("palette.numberedMap")}</Heading>
              </figcaption>
              <PaletteCanvas
                palette={palette}
                composition={composition}
                label={t("palette.numberedMapAlt", { count: palette.colors.length })}
                showContours={showContours}
                downloadFilename="szamozott-szinpaletta.png"
                downloadLabel={t("palette.downloadNumbered")}
                onDownloadError={setError}
              />
            </figure>

            <div className="border-t border-line pt-5">
              <Heading level={3}>{t("palette.perColorMaps")}</Heading>
              <p className="mt-1 text-muted">{t("palette.perColorDescription")}</p>
              <div className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {palette.colors.map((color) => (
                  <figure key={color.number} className="grid min-w-0 content-start gap-2">
                    <figcaption className="flex min-w-0 items-center gap-3">
                      <Swatch color={color.hex} />
                      <span className="min-w-0 tabular-nums">
                        <strong className="block font-semibold">{color.number} · {color.hex}</strong>
                        <span className="type-meta text-muted">{colorShare(color.pixelCount)}</span>
                      </span>
                    </figcaption>
                    <PaletteCanvas
                      palette={palette}
                      composition={composition}
                      colorNumber={color.number}
                      label={t("palette.perColorMapAlt", { number: color.number })}
                      showContours={showContours}
                      downloadFilename={`palettaszin-${String(color.number).padStart(2, "0")}-${color.hex.slice(1).toUpperCase()}.png`}
                      downloadLabel={t("palette.downloadColor", { number: color.number })}
                      onDownloadError={setError}
                    />
                  </figure>
                ))}
              </div>
            </div>
          </div>
        )}
      </Surface>
      <PaintPlanningWorkspace
        project={project}
        palette={palette}
        preferences={paintPreferences}
        onPreferencesChange={onPaintPreferencesChange}
      />
    </>
  );
}
