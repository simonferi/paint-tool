import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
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
  type PaintConsumptionEstimate,
  type PaintMixNote,
  type PaintMixSuggestion,
  type PaletteExtraction,
  type Project,
  type ProjectWorkspace,
} from "../../domain";
import {
  loadBundledPaintCatalogs,
  paintColorsFromCatalog,
} from "../../application/paint-catalog-service";
import { paintPlanningRepository } from "../../storage";

type PaintDraft = ProjectWorkspace["paint"]["draft"];

const emptyPaintDraft: PaintDraft = {
  ...defaultProjectWorkspace.paint.draft,
};

function formatNumber(value: number, locale: string, maximumFractionDigits = 1): string {
  return value.toLocaleString(locale, { maximumFractionDigits });
}

function sortPaints(paints: PaintColor[], locale: string): PaintColor[] {
  return [...paints].sort((first, second) =>
    first.manufacturer.localeCompare(second.manufacturer, locale)
    || first.name.localeCompare(second.name, locale)
    || first.id.localeCompare(second.id),
  );
}

function mixDescription(
  suggestion: PaintMixSuggestion,
  locale: string,
  massFractionSuffix: string,
): string {
  return suggestion.components
    .map(({ paint, fraction }) =>
      `${paint.manufacturer} · ${paint.name} (${formatNumber(fraction * 100, locale)}%${suggestion.model === "kubelka-munk-single-constant-v1" ? ` ${massFractionSuffix}` : ""})`,
    )
    .join(" + ");
}

function PaintInventoryForm({
  draft,
  editing,
  busy,
  onChange,
  onSubmit,
  onCancel,
}: {
  draft: PaintDraft;
  editing: boolean;
  busy: boolean;
  onChange: (draft: PaintDraft) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  return (
    <form onSubmit={onSubmit} className="mt-4 rounded-xl border border-stone-200 bg-stone-50 p-4">
      <h4 className="text-sm font-semibold text-stone-800">
        {editing ? t("paint.editPaint") : t("paint.addPaint")}
      </h4>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1.5 text-xs font-medium text-stone-600">
          {t("paint.manufacturer")}
          <input
            required
            maxLength={100}
            value={draft.manufacturer}
            onChange={(event) => onChange({ ...draft, manufacturer: event.target.value })}
            className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-stone-800"
          />
        </label>
        <label className="grid gap-1.5 text-xs font-medium text-stone-600">
          {t("paint.name")}
          <input
            required
            maxLength={100}
            value={draft.name}
            onChange={(event) => onChange({ ...draft, name: event.target.value })}
            className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-stone-800"
          />
        </label>
        <label className="grid gap-1.5 text-xs font-medium text-stone-600">
          {t("paint.pigmentCode")}
          <input
            maxLength={64}
            value={draft.pigmentCode}
            onChange={(event) => onChange({ ...draft, pigmentCode: event.target.value })}
            className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-stone-800"
          />
        </label>
        <label className="grid gap-1.5 text-xs font-medium text-stone-600">
          {t("paint.digitalSwatch")}
          <span className="flex items-center gap-3 rounded-lg border border-stone-200 bg-white px-3 py-1.5">
            <input
              type="color"
              aria-label={t("paint.swatchLabel")}
              value={draft.hex}
              onChange={(event) => onChange({ ...draft, hex: event.target.value.toUpperCase() })}
              className="size-8 cursor-pointer border-0 bg-transparent p-0"
            />
            <span className="text-sm text-stone-700">{draft.hex.toUpperCase()}</span>
          </span>
        </label>
      </div>
      <fieldset className="mt-4 rounded-lg border border-stone-200 bg-white p-3">
        <legend className="px-1 text-xs font-semibold text-stone-700">{t("paint.spectrumHeading")}</legend>
        <p className="text-xs leading-5 text-stone-500">{t("paint.spectrumDescription")}</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5 text-xs font-medium text-stone-600">
            <label htmlFor="paint-spectrum-provenance">{t("paint.spectrumProvenance")}</label>
            <select
              id="paint-spectrum-provenance"
              value={draft.spectralProvenance}
              onChange={(event) => onChange({
                ...draft,
                spectralProvenance: event.target.value as PaintDraft["spectralProvenance"],
              })}
              className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-stone-800"
            >
              <option value="measured">{t("paint.spectrumMeasured")}</option>
              <option value="manufacturer">{t("paint.spectrumManufacturer")}</option>
              <option value="estimated">{t("paint.spectrumEstimated")}</option>
            </select>
          </div>
          <label className="grid gap-1.5 text-xs font-medium text-stone-600">
            {t("paint.spectrumSource")}
            <input
              maxLength={300}
              value={draft.spectralSource}
              onChange={(event) => onChange({ ...draft, spectralSource: event.target.value })}
              className="rounded-lg border border-stone-200 px-3 py-2 text-sm text-stone-800"
            />
          </label>
          <label className="grid gap-1.5 text-xs font-medium text-stone-600 sm:col-span-2">
            {t("paint.spectrumSamples")}
            <textarea
              rows={3}
              maxLength={1000}
              value={draft.reflectanceSamples}
              onChange={(event) => onChange({ ...draft, reflectanceSamples: event.target.value })}
              className="resize-y rounded-lg border border-stone-200 px-3 py-2 font-mono text-xs text-stone-800"
              placeholder="0.08, 0.09, 0.10, …"
            />
          </label>
          <label className="flex items-start gap-2 text-xs leading-5 text-stone-600 sm:col-span-2">
            <input
              type="checkbox"
              checked={draft.infiniteLayerConfirmed}
              onChange={(event) => onChange({
                ...draft,
                infiniteLayerConfirmed: event.target.checked,
              })}
              className="mt-1"
            />
            {t("paint.spectrumInfiniteLayer")}
          </label>
          <label className="grid gap-1.5 text-xs font-medium text-stone-600">
            {t("paint.spectrumDensity")}
            <input
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              value={draft.densityGPerMl}
              onChange={(event) => onChange({ ...draft, densityGPerMl: event.target.value })}
              className="rounded-lg border border-stone-200 px-3 py-2 text-sm text-stone-800"
            />
          </label>
        </div>
      </fieldset>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-emerald-800 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
        >
          {editing ? t("paint.savePaint") : t("paint.addPaint")}
        </button>
        {editing && (
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-lg border border-stone-300 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-white disabled:opacity-50"
          >
            {t("paint.cancelEdit")}
          </button>
        )}
      </div>
    </form>
  );
}

function PaletteEstimateTable({
  estimate,
  unit,
}: {
  estimate: PaintConsumptionEstimate;
  unit: PaintAmountUnit;
}) {
  const { t, i18n } = useTranslation();
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[28rem] border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-stone-200 text-stone-500">
            <th scope="col" className="px-3 py-2 font-semibold">{t("paint.tableColor")}</th>
            <th scope="col" className="px-3 py-2 font-semibold">{t("paint.tableArea")}</th>
            <th scope="col" className="px-3 py-2 text-right font-semibold">{t("paint.tableEstimated")}</th>
          </tr>
        </thead>
        <tbody>
          {estimate.paletteRows.map((row) => (
            <tr key={row.number} className="border-b border-stone-100 last:border-0">
              <th scope="row" className="px-3 py-2 font-medium text-stone-700">
                <span className="inline-flex items-center gap-2">
                  <span aria-hidden="true" className="size-4 rounded border border-black/10" style={{ backgroundColor: row.hex }} />
                  {row.number} · {row.hex}
                </span>
              </th>
              <td className="px-3 py-2 text-stone-600">{formatNumber(row.areaPercent, i18n.language)}%</td>
              <td className="px-3 py-2 text-right font-medium text-stone-800">
                {formatNumber(row.quantity, i18n.language, 2)} {unit}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PaintDemandTable({
  estimate,
  unit,
}: {
  estimate: PaintConsumptionEstimate;
  unit: PaintAmountUnit;
}) {
  const { t, i18n } = useTranslation();
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[32rem] border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-stone-200 text-stone-500">
            <th scope="col" className="px-3 py-2 font-semibold">{t("paint.tablePaint")}</th>
            <th scope="col" className="px-3 py-2 font-semibold">{t("paint.tableCode")}</th>
            <th scope="col" className="px-3 py-2 text-right font-semibold">{t("paint.tableEstimated")}</th>
            <th scope="col" className="px-3 py-2 text-right font-semibold">{t("paint.tableTotalPercent")}</th>
          </tr>
        </thead>
        <tbody>
          {estimate.paintRows.map(({ paint, quantity, percentOfTotal }) => (
            <tr key={paint.id} className="border-b border-stone-100 last:border-0">
              <th scope="row" className="px-3 py-2 font-medium text-stone-700">
                <span className="inline-flex items-center gap-2">
                  <span aria-hidden="true" className="size-4 rounded border border-black/10" style={{ backgroundColor: paint.hex ?? "transparent" }} />
                  {paint.manufacturer} · {paint.name}
                </span>
              </th>
              <td className="px-3 py-2 text-stone-600">{paint.pigmentCode || "—"}</td>
              <td className="px-3 py-2 text-right font-medium text-stone-800">
                {formatNumber(quantity, i18n.language, 2)} {unit}
              </td>
              <td className="px-3 py-2 text-right text-stone-600">{formatNumber(percentOfTotal, i18n.language)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PaintPlanningWorkspace({
  project,
  palette,
  preferences,
  onPreferencesChange,
}: {
  project: Project;
  palette: PaletteExtraction | null;
  preferences: ProjectWorkspace["paint"];
  onPreferencesChange: (update: Partial<ProjectWorkspace["paint"]>) => void;
}) {
  const { t, i18n } = useTranslation();
  const [paints, setPaints] = useState<PaintColor[]>([]);
  const [mixNotes, setMixNotes] = useState<Record<string, string>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState<PaintDraft>(preferences.draft);
  const [editingPaintId, setEditingPaintId] = useState<string | null>(preferences.editingPaintId);
  const [totalAmount, setTotalAmount] = useState(preferences.totalAmount);
  const [unit, setUnit] = useState<PaintAmountUnit>(preferences.unit);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [catalogs, setCatalogs] = useState<ReturnType<typeof loadBundledPaintCatalogs>>([]);
  const [selectedCatalogId, setSelectedCatalogId] = useState("");
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogNotice, setCatalogNotice] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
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
    onPreferencesChange({ draft: emptyPaintDraft, editingPaintId: null });
  }

  function handleDraftChange(nextDraft: PaintDraft) {
    setDraft(nextDraft);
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
        setError(t("paint.spectrumValidation"));
        return;
      }
      opticalData = parsedOpticalData.data;
    }

    const densityText = draft.densityGPerMl.trim();
    const densityGPerMl = densityText === "" ? undefined : Number(densityText);
    if (densityGPerMl !== undefined && (!Number.isFinite(densityGPerMl) || densityGPerMl <= 0)) {
      setError(t("paint.spectrumValidation"));
      return;
    }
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
      setError(t("paint.validation"));
      return;
    }

    setBusy(true);
    setError(null);
    setStatus("");
    try {
      await paintPlanningRepository.savePaintColor(parsed.data);
      setPaints((current) => sortPaints([
        ...current.filter((paint) => paint.id !== parsed.data.id),
        parsed.data,
      ], i18n.language));
      setStatus(existing ? t("paint.saved") : t("paint.added"));
      resetPaintDraft();
    } catch (saveError: unknown) {
      setError(saveError instanceof Error
        ? t("paint.saveError", { details: saveError.message })
        : t("paint.saveFailed"));
    } finally {
      setBusy(false);
    }
  }

  function handleEditPaint(paint: PaintColor) {
    if (!paint.hex) return;
    setDraft({
      manufacturer: paint.manufacturer,
      name: paint.name,
      pigmentCode: paint.pigmentCode,
      hex: paint.hex,
      reflectanceSamples: paint.opticalData?.reflectance.join(", ") ?? "",
      spectralProvenance: paint.opticalData?.provenance ?? "measured",
      spectralSource: paint.opticalData?.source ?? "",
      infiniteLayerConfirmed: paint.opticalData !== undefined,
      densityGPerMl: paint.densityGPerMl?.toString() ?? "",
    });
    setEditingPaintId(paint.id);
    onPreferencesChange({
      draft: {
        manufacturer: paint.manufacturer,
        name: paint.name,
        pigmentCode: paint.pigmentCode,
        hex: paint.hex,
        reflectanceSamples: paint.opticalData?.reflectance.join(", ") ?? "",
        spectralProvenance: paint.opticalData?.provenance ?? "measured",
        spectralSource: paint.opticalData?.source ?? "",
        infiniteLayerConfirmed: paint.opticalData !== undefined,
        densityGPerMl: paint.densityGPerMl?.toString() ?? "",
      },
      editingPaintId: paint.id,
    });
    setError(null);
    setStatus("");
  }

  async function handleDeletePaint(paint: PaintColor) {
    setBusy(true);
    setError(null);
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
    } catch (importError: unknown) {
      setError(importError instanceof Error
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

  const amountMessage = validAmount
    ? ""
    : t("paint.amountInvalid");

  return (
    <section
      aria-labelledby="paint-planning-heading"
      id="step-paint-planning"
      className="rounded-2xl border border-stone-200 bg-white/85 p-6 shadow-sm"
    >
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-700">
          {t("paint.eyebrow")}
        </p>
        <h2 id="paint-planning-heading" className="mt-2 text-xl font-semibold">
          {t("paint.heading")}
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-stone-500">
          {t("paint.description")}
        </p>
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      )}
      <p role="status" aria-live="polite" className="mt-3 min-h-5 text-xs text-stone-500">
        {loading ? t("paint.loadInventory") : status}
      </p>

      <section aria-labelledby="paint-inventory-heading" className="mt-4 border-t border-stone-100 pt-5">
        <h3 id="paint-inventory-heading" className="text-base font-semibold text-stone-800">
          {t("paint.inventory")}
        </h3>
        <div className="mt-3 rounded-xl border border-emerald-100 bg-emerald-50/60 p-4">
          <h4 className="text-sm font-semibold text-emerald-950">{t("paint.catalogHeading")}</h4>
          <p className="mt-1 text-xs leading-5 text-emerald-900/75">{t("paint.catalogDescription")}</p>
          {catalogLoading ? (
            <p role="status" className="mt-3 text-xs text-stone-600">{t("paint.catalogLoading")}</p>
          ) : catalogs.length === 0 ? (
            <p role="status" className="mt-3 text-xs text-stone-600">{t("paint.catalogEmpty")}</p>
          ) : (
            <>
              <div className="mt-3 flex flex-wrap items-end gap-2">
                <label className="grid min-w-0 flex-1 gap-1.5 text-xs font-medium text-stone-600 sm:min-w-72">
                  {t("paint.catalogSelect")}
                  <select
                    aria-label={t("paint.catalogSelect")}
                    value={selectedCatalogId}
                    onChange={(event) => setSelectedCatalogId(event.target.value)}
                    disabled={busy}
                    className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-stone-800"
                  >
                    {catalogs.map(({ manifest }) => (
                      <option key={manifest.catalogId} value={manifest.catalogId}>
                        {manifest.title} · v{manifest.catalogVersion}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() => void handleImportCatalog()}
                  disabled={busy || selectedCatalogId === ""}
                  className="rounded-lg bg-emerald-800 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
                >
                  {t("paint.catalogImport")}
                </button>
              </div>
              {catalogs.find(({ manifest }) => manifest.catalogId === selectedCatalogId) && (
                <p className="mt-2 text-[10px] leading-4 text-stone-600">
                  {(() => {
                    const catalog = catalogs.find(({ manifest }) => manifest.catalogId === selectedCatalogId);
                    if (!catalog) return null;
                    return t("paint.catalogSource", {
                      source: catalog.manifest.source.title,
                      license: catalog.manifest.source.license,
                      count: catalog.samples.length,
                    });
                  })()}
                </p>
              )}
              {catalogNotice && (
                <p role="status" className="mt-2 text-xs text-amber-800">{catalogNotice}</p>
              )}
            </>
          )}
        </div>
        {paints.length === 0 && !loading ? (
          <p role="status" className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            {t("paint.noPaints")}
          </p>
        ) : (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {paints.map((paint) => (
              <li key={paint.id} className="flex min-w-0 items-center gap-3 rounded-lg border border-stone-200 p-3">
                <span
                  aria-hidden="true"
                  className="size-9 shrink-0 rounded-md border border-black/10"
                  style={{ backgroundColor: paint.hex ?? "transparent" }}
                />
                <span className="min-w-0 flex-1 text-xs leading-5 text-stone-700">
                  <strong className="block truncate">{paint.manufacturer} · {paint.name}</strong>
                  <span>
                    {paint.pigmentCode || t("paint.noCode")}
                    {" · "}
                    {paint.hex ?? t("paint.metadataOnly")}
                  </span>
                  <span className="block text-[10px] text-stone-500">
                    {paint.opticalData
                      ? t("paint.hasSpectrum")
                      : paint.hex
                        ? t("paint.rgbOnly")
                        : t("paint.metadataOnly")}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col gap-1">
                  <button
                    type="button"
                    onClick={() => handleEditPaint(paint)}
                    disabled={busy || !paint.hex}
                    aria-label={t("paint.editPaintLabel", { name: paint.name })}
                    className="rounded border border-stone-300 px-2 py-1 text-[10px] font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50"
                  >
                    {t("paint.edit")}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeletePaint(paint)}
                    disabled={busy}
                    aria-label={t("paint.deletePaintLabel", { name: paint.name })}
                    className="rounded border border-red-200 px-2 py-1 text-[10px] font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    {t("paint.delete")}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}

        <PaintInventoryForm
          draft={draft}
          editing={editingPaintId !== null}
          busy={busy || loading}
          onChange={handleDraftChange}
          onSubmit={(event) => void handleSavePaint(event)}
          onCancel={resetPaintDraft}
        />
      </section>

      <section aria-labelledby="mixing-heading" className="mt-6 border-t border-stone-100 pt-5">
        <h3 id="mixing-heading" className="text-base font-semibold text-stone-800">
          {t("paint.mixingHeading")}
        </h3>
        <p className="mt-1 text-xs leading-5 text-stone-500">
          {t("paint.mixingDescription")}
        </p>
        <div className="mt-3 grid gap-2 sm:max-w-2xl">
          <label className="grid gap-1.5 text-xs font-medium text-stone-600">
            {t("paint.mixingModel")}
            <select
              aria-label={t("paint.mixingModel")}
              value={preferences.mixingModel}
              onChange={(event) => onPreferencesChange({
                mixingModel: event.target.value as ProjectWorkspace["paint"]["mixingModel"],
              })}
              className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm text-stone-800"
            >
              <option value="rgb">{t("paint.mixingModelRgb")}</option>
              <option value="kubelka-munk">{t("paint.mixingModelKubelkaMunk")}</option>
            </select>
          </label>
          <p className="text-xs leading-5 text-stone-500">
            {preferences.mixingModel === "kubelka-munk"
              ? t("paint.kubelkaMunkModeDescription")
              : t("paint.rgbModeDescription")}
          </p>
          {preferences.mixingModel === "kubelka-munk" && (
            <p className="text-xs leading-5 text-amber-800">{t("paint.kmOnlySpectralInputs")}</p>
          )}
        </div>
        {!palette ? (
          <p role="status" className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            {t("paint.makePalette")}
          </p>
        ) : (
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            {palette.colors.map((color, index) => {
              const suggestion = suggestions[index];
              const savedNote = mixNotes[color.hex] ?? "";
              return (
                <article key={color.number} className="rounded-xl border border-stone-200 bg-white p-4">
                  <h4 className="flex items-center gap-2 text-sm font-semibold text-stone-800">
                    <span aria-hidden="true" className="size-5 rounded border border-black/10" style={{ backgroundColor: color.hex }} />
                    {color.number} · {color.hex}
                  </h4>
                  {loading ? (
                    <p className="mt-3 text-xs text-stone-500">{t("paint.inventoryPending")}</p>
                  ) : suggestion ? (
                    <>
                      <p className="mt-3 text-xs leading-5 text-stone-700">
                        {t("paint.suggestedMix", {
                          mix: mixDescription(
                            suggestion,
                            i18n.language,
                            t("paint.massFractionSuffix"),
                          ),
                        })}
                      </p>
                      <p className="mt-1 text-xs leading-5 text-stone-600">
                        {t("paint.estimatedColor")} <strong>{suggestion.estimatedHex}</strong>
                        {" · "}{suggestion.model === "kubelka-munk-single-constant-v1"
                          ? t("paint.deltaE00")
                          : t("paint.rgbDifference")}{" "}
                        {formatNumber(suggestion.model === "kubelka-munk-single-constant-v1"
                          ? suggestion.deltaE2000
                          : suggestion.rgbDistance, i18n.language, 1)}
                      </p>
                      <p className="mt-1 text-[10px] leading-4 text-stone-500">
                        {t(suggestion.model === "kubelka-munk-single-constant-v1"
                          ? "paint.mixingModelKubelkaMunk"
                          : "paint.mixingModelRgb")}
                      </p>
                      {suggestion.model === "kubelka-munk-single-constant-v1" && (
                        <p className="mt-1 text-[10px] leading-4 text-stone-500">
                          {t("paint.spectralSources", {
                            sources: suggestion.components.flatMap(({ paint }) => {
                              if (!paint.opticalData) return [];
                              const provenance = {
                                measured: t("paint.spectrumMeasured"),
                                manufacturer: t("paint.spectrumManufacturer"),
                                estimated: t("paint.spectrumEstimated"),
                              }[paint.opticalData.provenance];
                              return [
                                `${paint.manufacturer} · ${paint.name}: ${provenance} · ${paint.opticalData.source}`,
                              ];
                            }).join("; "),
                          })}
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="mt-3 text-xs text-stone-500">
                      {preferences.mixingModel === "kubelka-munk"
                        ? t("paint.kmUnavailable")
                        : t("paint.addForSuggestion")}
                    </p>
                  )}
                  <label className="mt-3 grid gap-1.5 text-xs font-medium text-stone-600">
                    {t("paint.noteLabel")}
                    <textarea
                      rows={2}
                      maxLength={500}
                      aria-label={t("paint.noteAria", { number: color.number })}
                      value={noteDrafts[color.hex] ?? savedNote}
                      onChange={(event) => setNoteDrafts((current) => ({
                        ...current,
                        [color.hex]: event.target.value,
                      }))}
                      className="resize-y rounded-lg border border-stone-200 px-3 py-2 text-sm text-stone-800"
                      placeholder={t("paint.notePlaceholder")}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleSaveNote(color.hex, color.number)}
                    disabled={loading}
                    aria-label={t("paint.saveNoteAria", { number: color.number })}
                    className="mt-2 rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50"
                  >
                    {t("paint.saveNote")}
                  </button>
                  {savedNote && (
                    <span className="ml-2 text-[10px] text-emerald-800">{t("paint.noteSaved")}</span>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section aria-labelledby="consumption-heading" className="mt-6 border-t border-stone-100 pt-5">
        <h3 id="consumption-heading" className="text-base font-semibold text-stone-800">
          {t("paint.consumptionHeading")}
        </h3>
        <p className="mt-1 max-w-3xl text-xs leading-5 text-stone-500">
          {t("paint.consumptionDescription")}
        </p>
        <div className="mt-4 grid gap-3 sm:max-w-lg sm:grid-cols-[minmax(0,1fr)_8rem]">
          <label className="grid gap-1.5 text-xs font-medium text-stone-600">
            {t("paint.totalAmount")}
            <input
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              value={totalAmount}
              onChange={(event) => {
                setTotalAmount(event.target.value);
                onPreferencesChange({ totalAmount: event.target.value });
              }}
              className="rounded-lg border border-stone-200 px-3 py-2.5 text-sm text-stone-800"
            />
          </label>
          <label className="grid gap-1.5 text-xs font-medium text-stone-600">
            {t("paint.amountUnit")}
            <select
              value={unit}
              onChange={(event) => {
                const nextUnit = event.target.value as PaintAmountUnit;
                setUnit(nextUnit);
                onPreferencesChange({ unit: nextUnit });
              }}
              className="rounded-lg border border-stone-200 bg-white px-3 py-2.5 text-sm text-stone-800"
            >
              <option value="g">{t("paint.grams")}</option>
              <option value="ml">{t("paint.millilitres")}</option>
            </select>
          </label>
        </div>

        <div className="mt-5 grid gap-5">
          <section aria-labelledby="palette-consumption-heading">
            <h4 id="palette-consumption-heading" className="text-sm font-semibold text-stone-800">
              {t("paint.paletteAmountHeading")}
            </h4>
            {!palette ? (
              <p role="status" className="mt-2 text-xs text-amber-800">{t("paint.makePaletteForArea")}</p>
            ) : !validAmount ? (
              <p role="status" className="mt-2 text-xs text-amber-800">{amountMessage}</p>
            ) : (
              <div className="mt-2 rounded-lg border border-stone-200">
                {estimate && <PaletteEstimateTable estimate={estimate} unit={unit} />}
              </div>
            )}
          </section>
          <section aria-labelledby="paint-consumption-heading">
            <h4 id="paint-consumption-heading" className="text-sm font-semibold text-stone-800">
              {t("paint.paintAmountHeading")}
            </h4>
            {!palette ? (
              <p role="status" className="mt-2 text-xs text-amber-800">{t("paint.makePaletteForPaint")}</p>
            ) : !validAmount ? (
              <p role="status" className="mt-2 text-xs text-amber-800">{amountMessage}</p>
            ) : loading ? (
              <p role="status" className="mt-2 text-xs text-stone-500">{t("paint.inventoryForEstimate")}</p>
            ) : paints.length === 0 ? (
              <p role="status" className="mt-2 text-xs text-amber-800">
                {t("paint.addPaintsForTotal")}
              </p>
            ) : estimate ? (
              <>
                {estimate.unmatchedPaletteNumbers.length > 0 && (
                  <p role="status" className="mt-2 text-xs text-amber-800">
                    {t("paint.missingMixes")}
                  </p>
                )}
                {estimate.missingDensityPaletteNumbers.length > 0 && (
                  <p role="status" className="mt-2 text-xs text-amber-800">
                    {t("paint.missingDensity")}
                  </p>
                )}
                {estimate.unmatchedPaletteNumbers.length === 0
                  && estimate.missingDensityPaletteNumbers.length === 0
                  && estimate.paintRows.length > 0 && (
                    <div className="mt-2 rounded-lg border border-stone-200">
                      <PaintDemandTable estimate={estimate} unit={unit} />
                    </div>
                  )}
              </>
            ) : null}
          </section>
        </div>
        {palette && validAmount && (
          <p className="mt-3 text-[11px] leading-5 text-stone-500">
            {t("paint.rounding")}
          </p>
        )}
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
          {t(preferences.mixingModel === "kubelka-munk"
            ? "paint.kubelkaMunkCaveat"
            : "paint.caveat")}
        </p>
      </section>
    </section>
  );
}
