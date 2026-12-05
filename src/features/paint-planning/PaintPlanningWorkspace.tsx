import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Check, Pencil, Trash2 } from "lucide-react";
import {
  Button,
  Checkbox,
  ColorWell,
  Field,
  Heading,
  Icon,
  IconButton,
  NumberInput,
  SectionHeader,
  Segmented,
  Select,
  StatusMessage,
  Subheading,
  Surface,
  Swatch,
  Tag,
  TextArea,
  TextInput,
} from "../../ui";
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

/** Validation messages shown under the paint form's fields. */
type PaintFormErrors = {
  samples?: string;
  density?: string;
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
  errors,
  onChange,
  onSubmit,
  onCancel,
}: {
  draft: PaintDraft;
  editing: boolean;
  busy: boolean;
  errors: PaintFormErrors;
  onChange: (draft: PaintDraft) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const spectrumHeadingId = useId();
  return (
    <form onSubmit={onSubmit} className="mt-6 grid gap-4 border-t border-line pt-5">
      <Subheading>{editing ? t("paint.editPaint") : t("paint.addPaint")}</Subheading>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("paint.manufacturer")}>
          <TextInput
            required
            maxLength={100}
            value={draft.manufacturer}
            onChange={(event) => onChange({ ...draft, manufacturer: event.target.value })}
          />
        </Field>
        <Field label={t("paint.name")}>
          <TextInput
            required
            maxLength={100}
            value={draft.name}
            onChange={(event) => onChange({ ...draft, name: event.target.value })}
          />
        </Field>
        <Field label={t("paint.pigmentCode")}>
          <TextInput
            maxLength={64}
            value={draft.pigmentCode}
            onChange={(event) => onChange({ ...draft, pigmentCode: event.target.value })}
          />
        </Field>
        <Field label={t("paint.digitalSwatch")}>
          <ColorWell
            aria-label={t("paint.swatchLabel")}
            value={draft.hex}
            onChange={(event) => onChange({ ...draft, hex: event.target.value.toUpperCase() })}
          />
        </Field>
      </div>
      <div role="group" aria-labelledby={spectrumHeadingId} className="grid gap-4 border-t border-line pt-4">
        <div className="grid gap-1">
          <p id={spectrumHeadingId} className="type-subheading text-ink">{t("paint.spectrumHeading")}</p>
          <p className="type-meta max-w-[80ch] text-muted">{t("paint.spectrumDescription")}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("paint.spectrumProvenance")}>
            <Select
              value={draft.spectralProvenance}
              onChange={(event) => onChange({
                ...draft,
                spectralProvenance: event.target.value as PaintDraft["spectralProvenance"],
              })}
            >
              <option value="measured">{t("paint.spectrumMeasured")}</option>
              <option value="manufacturer">{t("paint.spectrumManufacturer")}</option>
              <option value="estimated">{t("paint.spectrumEstimated")}</option>
            </Select>
          </Field>
          <Field label={t("paint.spectrumSource")}>
            <TextInput
              maxLength={300}
              value={draft.spectralSource}
              onChange={(event) => onChange({ ...draft, spectralSource: event.target.value })}
            />
          </Field>
          <Field label={t("paint.spectrumSamples")} error={errors.samples} className="sm:col-span-2">
            <TextArea
              monospace
              rows={3}
              maxLength={1000}
              value={draft.reflectanceSamples}
              onChange={(event) => onChange({ ...draft, reflectanceSamples: event.target.value })}
              placeholder="0.08, 0.09, 0.10, …"
            />
          </Field>
          <div className="sm:col-span-2">
            <Checkbox
              label={t("paint.spectrumInfiniteLayer")}
              checked={draft.infiniteLayerConfirmed}
              onChange={(event) => onChange({
                ...draft,
                infiniteLayerConfirmed: event.target.checked,
              })}
            />
          </div>
          <Field label={t("paint.spectrumDensity")} error={errors.density}>
            <NumberInput
              unit="g/ml"
              min="0"
              step="any"
              inputMode="decimal"
              value={draft.densityGPerMl}
              onChange={(event) => onChange({ ...draft, densityGPerMl: event.target.value })}
            />
          </Field>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={busy}>
          {editing ? t("paint.savePaint") : t("paint.addPaint")}
        </Button>
        {editing && (
          <Button variant="quiet" onClick={onCancel} disabled={busy}>
            {t("paint.cancelEdit")}
          </Button>
        )}
      </div>
    </form>
  );
}

const tableHead = "type-label px-3 py-2 text-muted";

function PaletteEstimateTable({
  estimate,
  unit,
}: {
  estimate: PaintConsumptionEstimate;
  unit: PaintAmountUnit;
}) {
  const { t, i18n } = useTranslation();
  return (
    <div className="w-full overflow-x-auto border-y border-line">
      <table className="w-full min-w-[28rem] border-collapse text-left tabular-nums">
        <thead>
          <tr className="border-b border-line">
            <th scope="col" className={tableHead}>{t("paint.tableColor")}</th>
            <th scope="col" className={tableHead}>{t("paint.tableArea")}</th>
            <th scope="col" className={`${tableHead} text-right`}>{t("paint.tableEstimated")}</th>
          </tr>
        </thead>
        <tbody>
          {estimate.paletteRows.map((row) => (
            <tr key={row.number} className="border-b border-line last:border-0">
              <th scope="row" className="px-3 py-2 font-medium">
                <span className="inline-flex items-center gap-2">
                  <Swatch size="sm" color={row.hex} />
                  {row.number} · {row.hex}
                </span>
              </th>
              <td className="px-3 py-2 text-muted">{formatNumber(row.areaPercent, i18n.language)}%</td>
              <td className="px-3 py-2 text-right font-semibold">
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
    <div className="w-full overflow-x-auto border-y border-line">
      <table className="w-full min-w-[32rem] border-collapse text-left tabular-nums">
        <thead>
          <tr className="border-b border-line">
            <th scope="col" className={tableHead}>{t("paint.tablePaint")}</th>
            <th scope="col" className={tableHead}>{t("paint.tableCode")}</th>
            <th scope="col" className={`${tableHead} text-right`}>{t("paint.tableEstimated")}</th>
            <th scope="col" className={`${tableHead} text-right`}>{t("paint.tableTotalPercent")}</th>
          </tr>
        </thead>
        <tbody>
          {estimate.paintRows.map(({ paint, quantity, percentOfTotal }) => (
            <tr key={paint.id} className="border-b border-line last:border-0">
              <th scope="row" className="px-3 py-2 font-medium">
                <span className="inline-flex items-center gap-2">
                  <Swatch size="sm" color={paint.hex} />
                  {paint.manufacturer} · {paint.name}
                </span>
              </th>
              <td className="px-3 py-2 text-muted">{paint.pigmentCode || "—"}</td>
              <td className="px-3 py-2 text-right font-semibold">
                {formatNumber(quantity, i18n.language, 2)} {unit}
              </td>
              <td className="px-3 py-2 text-right text-muted">{formatNumber(percentOfTotal, i18n.language)}%</td>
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
  const [formErrors, setFormErrors] = useState<PaintFormErrors>({});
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
        setError(null);
        setFormErrors({ samples: t("paint.spectrumValidation") });
        return;
      }
      opticalData = parsedOpticalData.data;
    }

    const densityText = draft.densityGPerMl.trim();
    const densityGPerMl = densityText === "" ? undefined : Number(densityText);
    if (densityGPerMl !== undefined && (!Number.isFinite(densityGPerMl) || densityGPerMl <= 0)) {
      setError(null);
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
    setFormErrors({});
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
  const selectedCatalog = catalogs.find(({ manifest }) => manifest.catalogId === selectedCatalogId);

  return (
    <Surface id="step-paint-planning" aria-labelledby="paint-planning-heading">
      <SectionHeader
        id="paint-planning-heading"
        title={t("paint.heading")}
        description={t("paint.description")}
      />

      <div className="mt-4 grid gap-2">
        {error && <StatusMessage kind="failure">{error}</StatusMessage>}
        <StatusMessage>{loading ? t("paint.loadInventory") : status}</StatusMessage>
      </div>

      <section aria-labelledby="paint-inventory-heading" className="mt-5 border-t border-line pt-5">
        <Heading id="paint-inventory-heading">{t("paint.inventory")}</Heading>

        <div className="mt-4 grid grid-cols-1 gap-3">
          <Subheading>{t("paint.catalogHeading")}</Subheading>
          <p className="max-w-[72ch] text-muted">{t("paint.catalogDescription")}</p>
          {catalogLoading ? (
            <StatusMessage>{t("paint.catalogLoading")}</StatusMessage>
          ) : catalogs.length === 0 ? (
            <StatusMessage>{t("paint.catalogEmpty")}</StatusMessage>
          ) : (
            <>
              <div className="flex flex-wrap items-end gap-3">
                <Field label={t("paint.catalogSelect")} className="w-[26rem] max-w-full">
                  <Select
                    value={selectedCatalogId}
                    onChange={(event) => setSelectedCatalogId(event.target.value)}
                    disabled={busy}
                  >
                    {catalogs.map(({ manifest }) => (
                      <option key={manifest.catalogId} value={manifest.catalogId}>
                        {manifest.title} · v{manifest.catalogVersion}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Button
                  onClick={() => void handleImportCatalog()}
                  disabled={busy || selectedCatalogId === ""}
                >
                  {t("paint.catalogImport")}
                </Button>
              </div>
              {selectedCatalog && (
                <p className="type-meta max-w-[80ch] text-muted">
                  {t("paint.catalogSource", {
                    source: selectedCatalog.manifest.source.title,
                    license: selectedCatalog.manifest.source.license,
                    count: selectedCatalog.samples.length,
                  })}
                </p>
              )}
              {catalogNotice && <StatusMessage kind="warning">{catalogNotice}</StatusMessage>}
            </>
          )}
        </div>

        {paints.length === 0 && !loading ? (
          <div className="mt-5">
            <StatusMessage kind="warning">{t("paint.noPaints")}</StatusMessage>
          </div>
        ) : (
          <ul className="mt-5 grid gap-x-8 border-t border-line sm:grid-cols-2">
            {paints.map((paint) => (
              <li key={paint.id} className="flex min-w-0 items-center gap-3 border-b border-line py-2">
                <Swatch size="lg" color={paint.hex} />
                <span className="grid min-w-0 flex-1 gap-[2px]">
                  <strong className="break-words font-semibold">{paint.manufacturer} · {paint.name}</strong>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="type-meta tabular-nums text-muted">
                      {paint.pigmentCode || t("paint.noCode")}
                      {paint.hex && ` · ${paint.hex}`}
                    </span>
                    <Tag>
                      {paint.opticalData
                        ? t("paint.hasSpectrum")
                        : paint.hex
                          ? t("paint.rgbOnly")
                          : t("paint.metadataOnly")}
                    </Tag>
                  </span>
                </span>
                <span className="flex shrink-0 items-center">
                  <IconButton
                    icon={Pencil}
                    label={t("paint.editPaintLabel", { name: paint.name })}
                    tooltipAlign="end"
                    onClick={() => handleEditPaint(paint)}
                    disabled={busy || !paint.hex}
                  />
                  <IconButton
                    icon={Trash2}
                    variant="destructive"
                    label={t("paint.deletePaintLabel", { name: paint.name })}
                    tooltipAlign="end"
                    onClick={() => void handleDeletePaint(paint)}
                    disabled={busy}
                  />
                </span>
              </li>
            ))}
          </ul>
        )}

        <PaintInventoryForm
          draft={draft}
          editing={editingPaintId !== null}
          busy={busy || loading}
          errors={formErrors}
          onChange={handleDraftChange}
          onSubmit={(event) => void handleSavePaint(event)}
          onCancel={resetPaintDraft}
        />
      </section>

      <section aria-labelledby="mixing-heading" className="mt-6 border-t border-line pt-5">
        <Heading id="mixing-heading">{t("paint.mixingHeading")}</Heading>
        <p className="mt-1 max-w-[72ch] text-muted">{t("paint.mixingDescription")}</p>
        <div className="mt-4 grid gap-2">
          <Segmented
            label={t("paint.mixingModel")}
            value={preferences.mixingModel}
            options={[
              { value: "rgb", label: t("paint.mixingModelRgb") },
              { value: "kubelka-munk", label: t("paint.mixingModelKubelkaMunk") },
            ]}
            onChange={(mixingModel) => onPreferencesChange({ mixingModel })}
          />
          <p className="type-meta max-w-[80ch] text-muted">
            {preferences.mixingModel === "kubelka-munk"
              ? t("paint.kubelkaMunkModeDescription")
              : t("paint.rgbModeDescription")}
          </p>
          {preferences.mixingModel === "kubelka-munk" && (
            <StatusMessage kind="warning">{t("paint.kmOnlySpectralInputs")}</StatusMessage>
          )}
        </div>
        {!palette ? (
          <div className="mt-4">
            <StatusMessage kind="warning">{t("paint.makePalette")}</StatusMessage>
          </div>
        ) : (
          <div className="mt-5 grid gap-x-8 border-t border-line lg:grid-cols-2">
            {palette.colors.map((color, index) => {
              const suggestion = suggestions[index];
              const savedNote = mixNotes[color.hex] ?? "";
              return (
                <article key={color.number} className="grid min-w-0 content-start gap-2 border-b border-line py-4">
                  <Subheading>
                    <span className="inline-flex items-center gap-2 tabular-nums">
                      <Swatch color={color.hex} />
                      {color.number} · {color.hex}
                    </span>
                  </Subheading>
                  {loading ? (
                    <p className="text-muted">{t("paint.inventoryPending")}</p>
                  ) : suggestion ? (
                    <>
                      <p>
                        {t("paint.suggestedMix", {
                          mix: mixDescription(
                            suggestion,
                            i18n.language,
                            t("paint.massFractionSuffix"),
                          ),
                        })}
                      </p>
                      <p className="tabular-nums text-muted">
                        {t("paint.estimatedColor")} <strong className="font-semibold text-ink">{suggestion.estimatedHex}</strong>
                        {" · "}{suggestion.model === "kubelka-munk-single-constant-v1"
                          ? t("paint.deltaE00")
                          : t("paint.rgbDifference")}{" "}
                        {formatNumber(suggestion.model === "kubelka-munk-single-constant-v1"
                          ? suggestion.deltaE2000
                          : suggestion.rgbDistance, i18n.language, 1)}
                      </p>
                      <p className="type-meta text-muted">
                        {t(suggestion.model === "kubelka-munk-single-constant-v1"
                          ? "paint.mixingModelKubelkaMunk"
                          : "paint.mixingModelRgb")}
                      </p>
                      {suggestion.model === "kubelka-munk-single-constant-v1" && (
                        <p className="type-meta break-words text-muted">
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
                    <p className="text-muted">
                      {preferences.mixingModel === "kubelka-munk"
                        ? t("paint.kmUnavailable")
                        : t("paint.addForSuggestion")}
                    </p>
                  )}
                  <Field label={t("paint.noteLabel")} className="mt-1">
                    <TextArea
                      rows={2}
                      maxLength={500}
                      aria-label={t("paint.noteAria", { number: color.number })}
                      value={noteDrafts[color.hex] ?? savedNote}
                      onChange={(event) => setNoteDrafts((current) => ({
                        ...current,
                        [color.hex]: event.target.value,
                      }))}
                      placeholder={t("paint.notePlaceholder")}
                    />
                  </Field>
                  <div className="flex flex-wrap items-center gap-3">
                    <Button
                      onClick={() => void handleSaveNote(color.hex, color.number)}
                      disabled={loading}
                      aria-label={t("paint.saveNoteAria", { number: color.number })}
                    >
                      {t("paint.saveNote")}
                    </Button>
                    {savedNote && (
                      <span className="type-meta inline-flex items-center gap-[5px] text-muted">
                        <Icon icon={Check} size={14} />
                        {t("paint.noteSaved")}
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section aria-labelledby="consumption-heading" className="mt-6 border-t border-line pt-5">
        <Heading id="consumption-heading">{t("paint.consumptionHeading")}</Heading>
        <p className="mt-1 max-w-[72ch] text-muted">{t("paint.consumptionDescription")}</p>
        <div className="mt-4 flex flex-wrap items-start gap-x-6 gap-y-4">
          <Field label={t("paint.totalAmount")} className="w-[16rem] max-w-full">
            <NumberInput
              unit={unit}
              min="0"
              step="any"
              inputMode="decimal"
              aria-invalid={totalAmount.trim() !== "" && !validAmount}
              value={totalAmount}
              onChange={(event) => {
                setTotalAmount(event.target.value);
                onPreferencesChange({ totalAmount: event.target.value });
              }}
            />
          </Field>
          <Segmented
            label={t("paint.amountUnit")}
            value={unit}
            options={[
              { value: "g", label: t("paint.grams") },
              { value: "ml", label: t("paint.millilitres") },
            ]}
            onChange={(nextUnit) => {
              setUnit(nextUnit);
              onPreferencesChange({ unit: nextUnit });
            }}
          />
        </div>

        <div className="mt-6 grid gap-6">
          <section aria-labelledby="palette-consumption-heading" className="grid min-w-0 grid-cols-1 justify-items-start gap-3">
            <Subheading id="palette-consumption-heading">{t("paint.paletteAmountHeading")}</Subheading>
            {!palette ? (
              <StatusMessage kind="warning">{t("paint.makePaletteForArea")}</StatusMessage>
            ) : !validAmount ? (
              <StatusMessage kind="warning">{amountMessage}</StatusMessage>
            ) : (
              estimate && <PaletteEstimateTable estimate={estimate} unit={unit} />
            )}
          </section>
          <section aria-labelledby="paint-consumption-heading" className="grid min-w-0 grid-cols-1 justify-items-start gap-3">
            <Subheading id="paint-consumption-heading">{t("paint.paintAmountHeading")}</Subheading>
            {!palette ? (
              <StatusMessage kind="warning">{t("paint.makePaletteForPaint")}</StatusMessage>
            ) : !validAmount ? (
              <StatusMessage kind="warning">{amountMessage}</StatusMessage>
            ) : loading ? (
              <StatusMessage>{t("paint.inventoryForEstimate")}</StatusMessage>
            ) : paints.length === 0 ? (
              <StatusMessage kind="warning">{t("paint.addPaintsForTotal")}</StatusMessage>
            ) : estimate ? (
              <>
                {estimate.unmatchedPaletteNumbers.length > 0 && (
                  <StatusMessage kind="warning">{t("paint.missingMixes")}</StatusMessage>
                )}
                {estimate.missingDensityPaletteNumbers.length > 0 && (
                  <StatusMessage kind="warning">{t("paint.missingDensity")}</StatusMessage>
                )}
                {estimate.unmatchedPaletteNumbers.length === 0
                  && estimate.missingDensityPaletteNumbers.length === 0
                  && estimate.paintRows.length > 0 && (
                    <PaintDemandTable estimate={estimate} unit={unit} />
                  )}
              </>
            ) : null}
          </section>
        </div>
        {palette && validAmount && (
          <p className="type-meta mt-4 max-w-[80ch] text-muted">{t("paint.rounding")}</p>
        )}
        <div className="mt-4">
          <StatusMessage kind="warning">
            {t(preferences.mixingModel === "kubelka-munk"
              ? "paint.kubelkaMunkCaveat"
              : "paint.caveat")}
          </StatusMessage>
        </div>
      </section>
    </Surface>
  );
}
