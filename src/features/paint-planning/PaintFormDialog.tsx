import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Checkbox,
  ColorWell,
  Dialog,
  Disclosure,
  Field,
  NumberInput,
  Select,
  StatusMessage,
  TextArea,
  TextInput,
} from "../../ui";
import type { ProjectWorkspace } from "../../domain";

export type PaintDraft = ProjectWorkspace["paint"]["draft"];

/** Validation messages shown under the paint form's fields. */
export type PaintFormErrors = {
  samples?: string;
  density?: string;
};

function hasOpticalData(draft: PaintDraft): boolean {
  return draft.reflectanceSamples.trim() !== "" || draft.densityGPerMl.trim() !== "";
}

/**
 * The form of one paint, opened to add a paint or to edit one. Closing it
 * without saving keeps what was entered.
 */
export function PaintFormDialog({
  open,
  editing,
  draft,
  busy,
  errors,
  error,
  onChange,
  onSubmit,
  onClose,
}: {
  open: boolean;
  editing: boolean;
  draft: PaintDraft;
  busy: boolean;
  errors: PaintFormErrors;
  /** A failure of the whole form: an invalid paint, or saving that did not succeed. */
  error: string | null;
  onChange: (draft: PaintDraft) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const opticalData = hasOpticalData(draft);
  const invalidOpticalData = Boolean(errors.samples || errors.density);

  useEffect(() => {
    // Opened for a paint that has optical data: the data is part of what is being edited.
    if (open) setAdvancedOpen(opticalData);
    // Only the moment of opening decides; typing into the fields must not close them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (invalidOpticalData) setAdvancedOpen(true);
  }, [invalidOpticalData]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={editing ? t("paint.editPaint") : t("paint.addPaint")}
      closeLabel={t("controls.close")}
      wide
    >
      <form data-ui="paint-form" onSubmit={onSubmit} className="grid min-w-0 gap-4">
        {error && <StatusMessage kind="failure">{error}</StatusMessage>}
        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <Field label={t("paint.manufacturer")}>
            <TextInput
              required
              maxLength={100}
              data-initial-focus=""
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

        <Disclosure
          label={t("paint.spectrumHeading")}
          hint={t("paint.spectrumUse")}
          open={advancedOpen}
          onOpenChange={setAdvancedOpen}
        >
          <p className="type-meta max-w-[80ch] text-muted">{t("paint.spectrumDescription")}</p>
          <div className="grid min-w-0 gap-4 sm:grid-cols-2">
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
        </Disclosure>

        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="quiet" onClick={onClose}>{t("controls.cancel")}</Button>
          <Button type="submit" variant="primary" busy={busy}>
            {editing ? t("paint.savePaint") : t("paint.addPaint")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
