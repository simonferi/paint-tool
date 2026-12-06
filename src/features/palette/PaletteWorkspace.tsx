import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAppStore } from "../../app/store";
import {
  Button,
  EmptyState,
  Field,
  Segmented,
  Select,
  StatusMessage,
  Surface,
  TextLink,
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
import { SaveState, type SettingsSaveState } from "../workspace/SaveState";
import { StepPanel } from "../workspace/StepPanel";
import { stepHash } from "../workspace/steps";
import { MapViewer } from "./MapViewer";
import { renderPaletteMapBlob } from "./palette-map";
import { SwatchList } from "./SwatchList";

const paletteSizes: PaletteSize[] = [4, 5, 6, 8, 10];
const progressKeys = {
  decode: "progress.decode",
  sample: "progress.sample",
  analyze: "progress.analyze",
  quantize: "progress.quantize",
  map: "progress.map",
  transform: "progress.transform",
} as const satisfies Record<ProcessingProgress["stage"], string>;

export function PaletteWorkspace({
  project,
  assets,
  composition,
  client,
  preferences,
  saveState,
  onPreferencesChange,
}: {
  project: Project;
  assets: ProjectAsset[];
  composition: CompositionPlan;
  client: ImageProcessingClient | null;
  preferences: ProjectWorkspace["palette"];
  saveState: SettingsSaveState;
  onPreferencesChange: (update: Partial<ProjectWorkspace["palette"]>) => void;
}) {
  const { t } = useTranslation();
  const { sourceRole, requestedColors, showContours } = preferences;
  const palette = useAppStore((state) => state.palette);
  const setPalette = useAppStore((state) => state.setPalette);
  const setPaletteStatus = useAppStore((state) => state.setPaletteStatus);
  const [selectedColor, setSelectedColor] = useState<number | null>(null);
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
    // The store may still hold the palette of the project or images shown before.
    setPalette(null);
    setPaletteStatus("idle");
    setSelectedColor(null);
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
  }, [activeAreaKey, assets, onPreferencesChange, setPalette, setPaletteStatus, storageProject.id, t]);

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
    setPaletteStatus("idle");
    setSelectedColor(null);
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
    setSelectedColor(null);
    setError(null);
    setBusy(true);
    setPaletteStatus("working");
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
      setPaletteStatus("idle");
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
        setPaletteStatus("error");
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
  const lead = t("palette.description");

  if (assets.length === 0) {
    return (
      <StepPanel step="palette" lead={lead}>
        <Surface>
          <EmptyState
            actions={(
              <TextLink href={stepHash("images")}>
                {t("workspace.openStep", { step: t("workspace.steps.images") })}
              </TextLink>
            )}
          >
            {t("palette.uploadRequired")}
          </EmptyState>
        </Surface>
      </StepPanel>
    );
  }

  return (
    <StepPanel
      step="palette"
      lead={lead}
      status={(
        <>
          {error && <StatusMessage kind="failure">{error}</StatusMessage>}
          {!selectedAsset && <StatusMessage kind="warning">{t("palette.sourceMissing")}</StatusMessage>}
          <StatusMessage>{[status, persistenceStatus].filter(Boolean).join(" ")}</StatusMessage>
          <SaveState state={saveState} linkToComposition />
        </>
      )}
    >
      <Surface>
        <div className="flex min-w-0 flex-wrap items-end gap-x-6 gap-y-4">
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

        {palette ? (
          <div className="mt-6 grid min-w-0 gap-x-8 gap-y-6 border-t border-line pt-5 lg:grid-cols-[260px_minmax(0,1fr)]">
            <div className="grid min-w-0 content-start gap-3">
              <SwatchList palette={palette} selected={selectedColor} onSelect={setSelectedColor} />
              <p className="type-meta text-muted">{t("palette.sizeHelp")}</p>
            </div>
            <MapViewer
              palette={palette}
              composition={composition}
              colorNumber={selectedColor}
              showContours={showContours}
              onShowContoursChange={(checked) => onPreferencesChange({ showContours: checked })}
              onExportError={setError}
            />
          </div>
        ) : !busy && (
          <p className="type-meta mt-4 max-w-[72ch] text-muted">{t("palette.sizeHelp")}</p>
        )}
      </Surface>
    </StepPanel>
  );
}
