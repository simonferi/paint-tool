import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check } from "lucide-react";
import {
  Button,
  EmptyState,
  Field,
  Icon,
  OptionRow,
  Segmented,
  StatusMessage,
  Subheading,
  Swatch,
  TextArea,
  TextLink,
} from "../../ui";
import type { PaintMixSuggestion, PaletteExtraction, ProjectWorkspace } from "../../domain";
import { stepHash } from "../workspace/steps";

type MixingModel = ProjectWorkspace["paint"]["mixingModel"];

function formatNumber(value: number, locale: string): string {
  return value.toLocaleString(locale, { maximumFractionDigits: 1 });
}

function isPhysical(suggestion: PaintMixSuggestion): boolean {
  return suggestion.model === "kubelka-munk-single-constant-v1";
}

function mixDescription(suggestion: PaintMixSuggestion, locale: string, massFractionSuffix: string): string {
  return suggestion.components
    .map(({ paint, fraction }) =>
      `${paint.manufacturer} · ${paint.name} (${formatNumber(fraction * 100, locale)}%${
        isPhysical(suggestion) ? ` ${massFractionSuffix}` : ""})`)
    .join(" + ");
}

/**
 * The mixing method, the palette colors as a list, and the suggestion and the
 * note of the selected color beside it.
 */
export function MixingView({
  palette,
  suggestions,
  loading,
  hasPaints,
  mixingModel,
  savedNotes,
  noteDrafts,
  onMixingModelChange,
  onNoteChange,
  onSaveNote,
  onOpenInventory,
}: {
  palette: PaletteExtraction | null;
  /** One entry per palette color, in the order of the palette; null where no mix was found. */
  suggestions: Array<PaintMixSuggestion | null>;
  loading: boolean;
  hasPaints: boolean;
  mixingModel: MixingModel;
  savedNotes: Record<string, string>;
  noteDrafts: Record<string, string>;
  onMixingModelChange: (mixingModel: MixingModel) => void;
  onNoteChange: (targetHex: string, note: string) => void;
  onSaveNote: (targetHex: string, colorNumber: number) => void;
  onOpenInventory: () => void;
}) {
  const { t, i18n } = useTranslation();
  const detailHeadingId = useId();
  const [selectedNumber, setSelectedNumber] = useState<number | null>(null);

  if (!palette) {
    return (
      <EmptyState
        actions={(
          <TextLink href={stepHash("palette")}>
            {t("workspace.openStep", { step: t("workspace.steps.palette") })}
          </TextLink>
        )}
      >
        {t("paint.makePalette")}
      </EmptyState>
    );
  }

  const selectedIndex = Math.max(0, palette.colors.findIndex((color) => color.number === selectedNumber));
  const color = palette.colors[selectedIndex];
  const suggestion = suggestions[selectedIndex] ?? null;
  const savedNote = savedNotes[color.hex] ?? "";
  const note = noteDrafts[color.hex] ?? savedNote;
  const physicalMode = mixingModel === "kubelka-munk";

  return (
    <div data-ui="mixing" className="grid min-w-0 grid-cols-1 gap-5">
      <div className="grid min-w-0 gap-2">
        <Segmented
          label={t("paint.mixingModel")}
          value={mixingModel}
          options={[
            { value: "rgb", label: t("paint.mixingModelRgb") },
            { value: "kubelka-munk", label: t("paint.mixingModelKubelkaMunk") },
          ]}
          onChange={onMixingModelChange}
        />
        <p data-ui="mixing-method" className="type-meta max-w-[80ch] text-muted">
          {physicalMode ? t("paint.kubelkaMunkModeDescription") : t("paint.rgbModeDescription")}
          {physicalMode && <> {t("paint.kmOnlySpectralInputs")}</>}
        </p>
      </div>

      <div className="grid min-w-0 gap-x-8 gap-y-5 border-t border-line pt-5 lg:grid-cols-[280px_minmax(0,1fr)]">
        <ul data-ui="mixing-list" aria-label={t("paint.colorList")} className="grid min-w-0 content-start gap-1">
          {palette.colors.map((item, index) => {
            const itemSuggestion = suggestions[index];
            return (
              <li key={item.number} className="min-w-0">
                <OptionRow
                  selected={index === selectedIndex}
                  onSelect={() => setSelectedNumber(item.number)}
                  leading={<Swatch size="lg" color={item.hex} />}
                  title={`${item.number} · ${item.hex}`}
                  detail={loading
                    ? t("paint.inventoryPending")
                    : itemSuggestion
                      ? itemSuggestion.components.map(({ paint }) => paint.name).join(" + ")
                      : t("paint.noSuggestion")}
                />
              </li>
            );
          })}
        </ul>

        <section
          data-ui="mixing-detail"
          aria-labelledby={detailHeadingId}
          className="grid min-w-0 content-start gap-3"
        >
          <Subheading id={detailHeadingId}>
            <span className="inline-flex items-center gap-2 tabular-nums">
              <Swatch color={color.hex} />
              {t("paint.colorTitle", { number: color.number, hex: color.hex })}
            </span>
          </Subheading>

          {loading ? (
            <p className="text-muted">{t("paint.inventoryPending")}</p>
          ) : suggestion ? (
            <div className="grid min-w-0 gap-1">
              <p className="break-words">
                {t("paint.suggestedMix", {
                  mix: mixDescription(suggestion, i18n.language, t("paint.massFractionSuffix")),
                })}
              </p>
              <p className="flex flex-wrap items-center gap-x-2 tabular-nums text-muted">
                <Swatch size="sm" color={suggestion.estimatedHex} />
                <span>
                  {t("paint.estimatedColor")}{" "}
                  <strong className="font-semibold text-ink">{suggestion.estimatedHex}</strong>
                  {" · "}{isPhysical(suggestion) ? t("paint.deltaE00") : t("paint.rgbDifference")}{" "}
                  {formatNumber(suggestion.deltaE2000 ?? suggestion.rgbDistance, i18n.language)}
                </span>
              </p>
              <p data-ui="mixing-model" className="type-meta text-muted">
                {t(isPhysical(suggestion) ? "paint.mixingModelKubelkaMunk" : "paint.mixingModelRgb")}
              </p>
              {isPhysical(suggestion) && (
                <p className="type-meta break-words text-muted">
                  {t("paint.spectralSources", {
                    sources: suggestion.components.flatMap(({ paint }) => {
                      if (!paint.opticalData) return [];
                      const provenance = {
                        measured: t("paint.spectrumMeasured"),
                        manufacturer: t("paint.spectrumManufacturer"),
                        estimated: t("paint.spectrumEstimated"),
                      }[paint.opticalData.provenance];
                      return [`${paint.manufacturer} · ${paint.name}: ${provenance} · ${paint.opticalData.source}`];
                    }).join("; "),
                  })}
                </p>
              )}
            </div>
          ) : (
            <EmptyState
              actions={!hasPaints && <Button onClick={onOpenInventory}>{t("paint.tabInventory")}</Button>}
            >
              {physicalMode && hasPaints ? t("paint.kmUnavailable") : t("paint.addForSuggestion")}
            </EmptyState>
          )}

          <Field label={t("paint.noteLabel")}>
            <TextArea
              rows={3}
              maxLength={500}
              aria-label={t("paint.noteAria", { number: color.number })}
              value={note}
              onChange={(event) => onNoteChange(color.hex, event.target.value)}
              placeholder={t("paint.notePlaceholder")}
            />
          </Field>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              onClick={() => onSaveNote(color.hex, color.number)}
              disabled={loading}
              aria-label={t("paint.saveNoteAria", { number: color.number })}
            >
              {t("paint.saveNote")}
            </Button>
            {savedNote !== "" && note === savedNote && (
              <span data-ui="note-saved" className="type-meta inline-flex items-center gap-[5px] text-muted">
                <Icon icon={Check} size={14} />
                {t("paint.noteSaved")}
              </span>
            )}
          </div>

          <StatusMessage kind="warning">
            {t(physicalMode ? "paint.kubelkaMunkCaveat" : "paint.caveat")}
          </StatusMessage>
        </section>
      </div>
    </div>
  );
}
