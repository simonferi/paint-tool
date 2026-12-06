import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useAppStore } from "../../app/store";
import { StatusMessage, Surface, Tabs } from "../../ui";
import i18nInstance from "../../i18n";
import {
  calculatePaintConsumption,
  createId,
  defaultProjectWorkspace,
  paintColorSchema,
  paintMixNoteSchema,
  paintOpticalDataSchema,
  suggestKubelkaMunkMix,
  suggestPaintMix,
  type PaintAmountUnit,
  type PaintColor,
  type PaintMixNote,
  type Project,
  type ProjectWorkspace,
} from "../../domain";
import {
  loadBundledPaintCatalogs,
  paintColorsFromCatalog,
} from "../../application/paint-catalog-service";
import { paintPlanningRepository } from "../../storage";
import { SaveState, type SettingsSaveState } from "../workspace/SaveState";
import { StepPanel } from "../workspace/StepPanel";
import { CatalogImportDialog, type BundledCatalogs } from "./CatalogImportDialog";
import { InventoryView } from "./InventoryView";
import { MixingView } from "./MixingView";
import { PaintFormDialog, type PaintDraft, type PaintFormErrors } from "./PaintFormDialog";
import { QuantitiesView } from "./QuantitiesView";

type PaintView = "inventory" | "mixing" | "quantities";

const emptyPaintDraft: PaintDraft = {
  ...defaultProjectWorkspace.paint.draft,
};

function sortPaints(paints: PaintColor[], locale: string): PaintColor[] {
  return [...paints].sort((first, second) =>
    first.manufacturer.localeCompare(second.manufacturer, locale)
    || first.name.localeCompare(second.name, locale)
    || first.id.localeCompare(second.id),
  );
}

function draftOf(paint: PaintColor & { hex: string }): PaintDraft {
  return {
    manufacturer: paint.manufacturer,
    name: paint.name,
    pigmentCode: paint.pigmentCode,
    hex: paint.hex,
    reflectanceSamples: paint.opticalData?.reflectance.join(", ") ?? "",
    spectralProvenance: paint.opticalData?.provenance ?? "measured",
    spectralSource: paint.opticalData?.source ?? "",
    infiniteLayerConfirmed: paint.opticalData !== undefined,
    densityGPerMl: paint.densityGPerMl?.toString() ?? "",
  };
}

export function PaintPlanningWorkspace({
  project,
  preferences,
  saveState,
  onPreferencesChange,
}: {
  project: Project;
  preferences: ProjectWorkspace["paint"];
  saveState: SettingsSaveState;
  onPreferencesChange: (update: Partial<ProjectWorkspace["paint"]>) => void;
}) {
  const { t, i18n } = useTranslation();
  const palette = useAppStore((state) => state.palette);
  const setPaintInventory = useAppStore((state) => state.setPaintInventory);
  const [view, setView] = useState<PaintView>("inventory");
  const [formOpen, setFormOpen] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [paints, setPaints] = useState<PaintColor[]>([]);
  const [mixNotes, setMixNotes] = useState<Record<string, string>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState<PaintDraft>(preferences.draft);
  const [editingPaintId, setEditingPaintId] = useState<string | null>(preferences.editingPaintId);
  const [totalAmount, setTotalAmount] = useState(preferences.totalAmount);
  const [unit, setUnit] = useState<PaintAmountUnit>(preferences.unit);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [catalogs, setCatalogs] = useState<BundledCatalogs>([]);
  const [selectedCatalogId, setSelectedCatalogId] = useState("");
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogNotice, setCatalogNotice] = useState("");
  const [error, setError] = useState<string | null>(null);
  /** A failure of the action of the open dialog; shown inside it, above the page it covers. */
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<PaintFormErrors>({});
  const [status, setStatus] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    Promise.all([
      paintPlanningRepository.listPaintColors(project.id),
      paintPlanningRepository.listMixNotes(project.id),
    ])
      .then(([storedPaints, storedNotes]) => {
        if (!active) return;
        const noteValues = Object.fromEntries(
          storedNotes.map((note) => [note.targetHex, note.note]),
        );
        setPaints(storedPaints);
        setMixNotes(noteValues);
        setNoteDrafts(noteValues);
        setError(null);
      })
      .catch((loadError: unknown) => {
        if (active) {
          setLoadFailed(true);
          setError(loadError instanceof Error
            ? i18nInstance.t("paint.loadError", { details: loadError.message })
            : i18nInstance.t("paint.loadFailed"));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [project.id]);

  useEffect(() => {
    setPaintInventory(paints.length, loading ? "loading" : loadFailed ? "error" : "ready");
  }, [loadFailed, loading, paints.length, setPaintInventory]);

  useEffect(() => {
    try {
      const bundledCatalogs = loadBundledPaintCatalogs();
      setCatalogs(bundledCatalogs);
      setSelectedCatalogId(bundledCatalogs[0]?.manifest.catalogId ?? "");
    } catch (loadError: unknown) {
      setError(loadError instanceof Error
        ? i18nInstance.t("paint.catalogLoadError", { details: loadError.message })
        : i18nInstance.t("paint.catalogLoadFailed"));
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    setDraft(preferences.draft);
    setEditingPaintId(preferences.editingPaintId);
    setTotalAmount(preferences.totalAmount);
    setUnit(preferences.unit);
  }, [preferences]);

  useEffect(() => {
    if (loading || Object.keys(noteDrafts).length === 0) return undefined;
    const timer = window.setTimeout(() => {
      Promise.all(Object.entries(noteDrafts).map(async ([targetHex, note]) => {
        if (note.trim() === "") {
          await paintPlanningRepository.deleteMixNote(project.id, targetHex);
          return;
        }
        await paintPlanningRepository.saveMixNote(paintMixNoteSchema.parse({
          id: `mix-note:v1:${project.id}:${targetHex}`,
          schemaVersion: 1,
          projectId: project.id,
          targetHex,
          note,
          updatedAt: new Date().toISOString(),
        }));
      }))
        .then(() => {
          setMixNotes(noteDrafts);
          setStatus(t("paint.noteAutoSaved"));
        })
        .catch((saveError: unknown) => {
          setError(saveError instanceof Error
            ? t("paint.noteSaveError", { details: saveError.message })
            : t("paint.noteSaveFailed"));
        });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [loading, noteDrafts, project.id, t]);

  const suggestions = useMemo(
    () => palette?.colors.map((color) => preferences.mixingModel === "kubelka-munk"
      ? suggestKubelkaMunkMix(color.hex, paints)
      : suggestPaintMix(color.hex, paints)) ?? [],
    [palette, paints, preferences.mixingModel],
  );
  const parsedAmount = Number(totalAmount);
  const validAmount = totalAmount.trim() !== "" && Number.isFinite(parsedAmount) && parsedAmount > 0;
  const estimate = useMemo(() => {
    if (!palette || !validAmount) return null;
    return calculatePaintConsumption(
      palette.colors,
      parsedAmount,
      suggestions,
      unit,
    );
  }, [palette, parsedAmount, suggestions, unit, validAmount]);

  function resetPaintDraft() {
    setDraft(emptyPaintDraft);
    setEditingPaintId(null);
    setFormErrors({});
    onPreferencesChange({ draft: emptyPaintDraft, editingPaintId: null });
  }

  function handleDraftChange(nextDraft: PaintDraft) {
    setDraft(nextDraft);
    setFormErrors({});
    onPreferencesChange({ draft: nextDraft });
  }

  async function handleSavePaint(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const now = new Date().toISOString();
    const existing = paints.find((paint) => paint.id === editingPaintId);
    const reflectanceText = draft.reflectanceSamples.trim();
    let opticalData: PaintColor["opticalData"];
    if (reflectanceText !== "") {
      const reflectance = reflectanceText.split(/[\s,;]+/).map(Number);
      const parsedOpticalData = paintOpticalDataSchema.safeParse({
        schemaVersion: 1,
        provenance: draft.spectralProvenance,
        source: draft.spectralSource,
        wavelengthStartNm: 380,
        wavelengthIntervalNm: 10,
        measurementCondition: "diffuse-infinite-layer",
        reflectance,
      });
      if (!draft.infiniteLayerConfirmed || !parsedOpticalData.success) {
        setDialogError(null);
        setFormErrors({ samples: t("paint.spectrumValidation") });
        return;
      }
      opticalData = parsedOpticalData.data;
    }

    const densityText = draft.densityGPerMl.trim();
    const densityGPerMl = densityText === "" ? undefined : Number(densityText);
    if (densityGPerMl !== undefined && (!Number.isFinite(densityGPerMl) || densityGPerMl <= 0)) {
      setDialogError(null);
      setFormErrors({ density: t("paint.spectrumValidation") });
      return;
    }
    setFormErrors({});
    const parsed = paintColorSchema.safeParse({
      id: existing?.id ?? createId<"PaintId">(),
      schemaVersion: 2,
      projectId: project.id,
      manufacturer: draft.manufacturer,
      name: draft.name,
      pigmentCode: draft.pigmentCode,
      hex: draft.hex,
      opticalData,
      densityGPerMl,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    });
    if (!parsed.success) {
      setDialogError(t("paint.validation"));
      return;
    }

    setBusy(true);
    setError(null);
    setDialogError(null);
    setCatalogNotice("");
    setStatus("");
    try {
      await paintPlanningRepository.savePaintColor(parsed.data);
      setPaints((current) => sortPaints([
        ...current.filter((paint) => paint.id !== parsed.data.id),
        parsed.data,
      ], i18n.language));
      setStatus(existing ? t("paint.saved") : t("paint.added"));
      resetPaintDraft();
      setFormOpen(false);
    } catch (saveError: unknown) {
      setDialogError(saveError instanceof Error
        ? t("paint.saveError", { details: saveError.message })
        : t("paint.saveFailed"));
    } finally {
      setBusy(false);
    }
  }

  function handleAddPaint() {
    // A draft left from editing a paint belongs to that paint; a new paint starts empty.
    if (editingPaintId !== null) resetPaintDraft();
    setDialogError(null);
    setFormOpen(true);
  }

  function handleEditPaint(paint: PaintColor) {
    const { hex } = paint;
    if (!hex) return;
    // Opening the paint whose draft was left unsaved continues that draft.
    if (editingPaintId !== paint.id) {
      const nextDraft = draftOf({ ...paint, hex });
      setDraft(nextDraft);
      setEditingPaintId(paint.id);
      onPreferencesChange({ draft: nextDraft, editingPaintId: paint.id });
    }
    setFormErrors({});
    setDialogError(null);
    setFormOpen(true);
  }

  async function handleDeletePaint(paint: PaintColor) {
    setBusy(true);
    setError(null);
    setCatalogNotice("");
    setStatus("");
    try {
      await paintPlanningRepository.deletePaintColor(paint.id);
      setPaints((current) => current.filter((item) => item.id !== paint.id));
      if (editingPaintId === paint.id) resetPaintDraft();
      setStatus(t("paint.removed", { name: paint.name }));
    } catch (deleteError: unknown) {
      setError(deleteError instanceof Error
        ? t("paint.deleteError", { details: deleteError.message })
        : t("paint.deleteFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function handleImportCatalog() {
    const catalog = catalogs.find(({ manifest }) => manifest.catalogId === selectedCatalogId);
    if (!catalog) return;

    setBusy(true);
    setError(null);
    setDialogError(null);
    setCatalogNotice("");
    setStatus("");
    try {
      const result = paintColorsFromCatalog(catalog, project.id, new Date().toISOString());
      await paintPlanningRepository.savePaintColors(result.paints);
      setPaints((current) => sortPaints([
        ...current.filter((paint) => !result.paints.some(({ id }) => id === paint.id)),
        ...result.paints,
      ], i18n.language));
      setStatus(t("paint.catalogImported", {
        catalog: catalog.manifest.title,
        count: result.paints.length,
      }));
      if (result.metadataOnlySamples.length > 0) {
        setCatalogNotice(t("paint.catalogImportMetadataOnly", {
          count: result.metadataOnlySamples.length,
        }));
      } else if (result.skippedSamples.length > 0) {
        setCatalogNotice(t("paint.catalogImportPartial", {
          count: result.skippedSamples.length,
        }));
      }
      setCatalogOpen(false);
    } catch (importError: unknown) {
      setDialogError(importError instanceof Error
        ? t("paint.catalogImportError", { details: importError.message })
        : t("paint.catalogImportFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveNote(targetHex: string, colorNumber: number) {
    const noteText = noteDrafts[targetHex] ?? "";
    setError(null);
    setStatus("");
    try {
      if (noteText.trim() === "") {
        await paintPlanningRepository.deleteMixNote(project.id, targetHex);
        setMixNotes((current) => {
          const next = { ...current };
          delete next[targetHex];
          return next;
        });
        setNoteDrafts((current) => {
          const next = { ...current };
          delete next[targetHex];
          return next;
        });
        setStatus(t("paint.noteDeleted", { number: colorNumber }));
        return;
      }

      const savedNote: PaintMixNote = paintMixNoteSchema.parse({
        id: `mix-note:v1:${project.id}:${targetHex}`,
        schemaVersion: 1,
        projectId: project.id,
        targetHex,
        note: noteText,
        updatedAt: new Date().toISOString(),
      });
      await paintPlanningRepository.saveMixNote(savedNote);
      setMixNotes((current) => ({ ...current, [savedNote.targetHex]: savedNote.note }));
      setNoteDrafts((current) => ({ ...current, [savedNote.targetHex]: savedNote.note }));
      setStatus(t("paint.noteSavedStatus", { number: colorNumber }));
    } catch (saveError: unknown) {
      setError(saveError instanceof Error
        ? t("paint.noteSaveError", { details: saveError.message })
        : t("paint.noteSaveFailed"));
    }
  }

  const hasPaints = paints.length > 0;

  return (
    <StepPanel
      step="paint"
      lead={t("paint.description")}
      status={(
        <>
          {error && <StatusMessage kind="failure">{error}</StatusMessage>}
          <StatusMessage kind={catalogNotice ? "warning" : "neutral"}>
            {loading ? t("paint.loadInventory") : [status, catalogNotice].filter(Boolean).join(" ")}
          </StatusMessage>
          <SaveState state={saveState} linkToComposition />
        </>
      )}
    >
      <Surface>
        <Tabs
          label={t("paint.views")}
          value={view}
          onChange={setView}
          items={[
            {
              value: "inventory",
              label: t("paint.tabInventory"),
              content: (
                <InventoryView
                  paints={paints}
                  loading={loading}
                  busy={busy}
                  onAdd={handleAddPaint}
                  onImport={() => {
                    setDialogError(null);
                    setCatalogOpen(true);
                  }}
                  onEdit={handleEditPaint}
                  onDelete={(paint) => void handleDeletePaint(paint)}
                />
              ),
            },
            {
              value: "mixing",
              label: t("paint.tabMixing"),
              content: (
                <MixingView
                  palette={palette}
                  suggestions={suggestions}
                  loading={loading}
                  hasPaints={hasPaints}
                  mixingModel={preferences.mixingModel}
                  savedNotes={mixNotes}
                  noteDrafts={noteDrafts}
                  onMixingModelChange={(mixingModel) => onPreferencesChange({ mixingModel })}
                  onNoteChange={(targetHex, note) => setNoteDrafts((current) => ({
                    ...current,
                    [targetHex]: note,
                  }))}
                  onSaveNote={(targetHex, colorNumber) => void handleSaveNote(targetHex, colorNumber)}
                  onOpenInventory={() => setView("inventory")}
                />
              ),
            },
            {
              value: "quantities",
              label: t("paint.tabQuantities"),
              content: (
                <QuantitiesView
                  palette={palette}
                  estimate={estimate}
                  loading={loading}
                  hasPaints={hasPaints}
                  totalAmount={totalAmount}
                  validAmount={validAmount}
                  unit={unit}
                  mixingModel={preferences.mixingModel}
                  onTotalAmountChange={(nextAmount) => {
                    setTotalAmount(nextAmount);
                    onPreferencesChange({ totalAmount: nextAmount });
                  }}
                  onUnitChange={(nextUnit) => {
                    setUnit(nextUnit);
                    onPreferencesChange({ unit: nextUnit });
                  }}
                  onOpenInventory={() => setView("inventory")}
                />
              ),
            },
          ]}
        />
      </Surface>

      <PaintFormDialog
        open={formOpen}
        editing={editingPaintId !== null}
        draft={draft}
        busy={busy}
        errors={formErrors}
        error={dialogError}
        onChange={handleDraftChange}
        onSubmit={(event) => void handleSavePaint(event)}
        onClose={() => setFormOpen(false)}
      />
      <CatalogImportDialog
        open={catalogOpen}
        catalogs={catalogs}
        loading={catalogLoading}
        selectedId={selectedCatalogId}
        busy={busy}
        error={dialogError}
        onSelect={setSelectedCatalogId}
        onImport={() => void handleImportCatalog()}
        onClose={() => setCatalogOpen(false)}
      />
    </StepPanel>
  );
}
