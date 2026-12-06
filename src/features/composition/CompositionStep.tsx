import { useId } from "react";
import { useTranslation } from "react-i18next";
import type { CompositionPlan, GridMode, Project, ProjectAsset } from "../../domain";
import {
  Disclosure,
  EmptyState,
  Field,
  FieldMessage,
  NumberInput,
  Segmented,
  Select,
  Slider,
  Stepper,
  Surface,
  TextLink,
} from "../../ui";
import { SaveState, type SettingsSaveState } from "../workspace/SaveState";
import { StepPanel } from "../workspace/StepPanel";
import { stepHash } from "../workspace/steps";
import { CompositionPreview } from "./CompositionPreview";
import { compositionSummary, validateCompositionPlan } from "./geometry";

const frameDefaults = { scale: 1, offsetX: 0, offsetY: 0 };
const roles = ["reference", "artwork"] as const;

/** The second step: the frame and the guide grid over the reference and the work in progress. */
export function CompositionStep({
  project,
  assets,
  plan,
  saveState,
  onPlanChange,
  onCropFrameChange,
}: {
  project: Project;
  assets: ProjectAsset[];
  plan: CompositionPlan;
  saveState: SettingsSaveState;
  onPlanChange: (plan: CompositionPlan) => void;
  onCropFrameChange: (crop: CompositionPlan["crop"]) => void;
}) {
  const { t, i18n } = useTranslation();
  const sizeMessageId = useId();
  const gridMessageId = useId();
  const errors = validateCompositionPlan(plan);
  const sizeError = errors.includes("composition.errors.customAspect");
  const gridError = errors.includes("composition.errors.customGrid");
  const cellError = errors.find((error) => (
    error === "composition.errors.metricSettings" || error === "composition.errors.gridTooDense"
  ));
  const shown = roles.flatMap((role) => {
    const asset = assets.find((item) => item.role === role);
    return asset ? [asset] : [];
  });

  function summaryText(): string | null {
    const summary = compositionSummary(plan);
    const number = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 });
    if (summary.type === "error") return null;
    if (summary.type === "none") return t("composition.summaryNoGrid");
    if (summary.type === "diagonals") return t("composition.summaryDiagonals");
    if (summary.type === "metric") {
      return t("composition.summaryMetric", { ...summary, cellCm: number.format(summary.cellCm) });
    }
    if (summary.widthSpacing === null || summary.heightSpacing === null) {
      return t("composition.summaryGridMissingSize", summary);
    }
    return t(plan.grid.mode === "custom" ? "composition.summaryCustomGrid" : "composition.summaryGrid", {
      ...summary,
      widthSpacing: number.format(summary.widthSpacing),
      heightSpacing: number.format(summary.heightSpacing),
    });
  }

  const summary = summaryText();

  return (
    <StepPanel
      step="composition"
      lead={t("composition.description")}
      status={<SaveState state={saveState} />}
    >
      <Surface>
        <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="grid min-w-0 content-start gap-3">
            {shown.length === 0 ? (
              <EmptyState
                actions={<TextLink href={stepHash("images")}>{t("workspace.openStep", { step: t("workspace.steps.images") })}</TextLink>}
              >
                {t("composition.needsImage")}
              </EmptyState>
            ) : (
              <div className={`grid min-w-0 gap-4 ${shown.length > 1 ? "sm:grid-cols-2" : ""}`}>
                {shown.map((asset) => (
                  <CompositionPreview
                    key={`${asset.role}-${asset.id}`}
                    project={project}
                    asset={asset}
                    plan={plan}
                    onCropFrameChange={asset.role === "reference" ? onCropFrameChange : undefined}
                  />
                ))}
              </div>
            )}
            {summary && <p data-ui="composition-summary" className="tabular-nums text-ink">{summary}</p>}
            {shown.length > 0 && <p className="type-meta max-w-[72ch] text-muted">{t("composition.frameHelp")}</p>}
          </div>

          <div className="grid min-w-0 content-start gap-4">
            <Segmented
              label={t("composition.frameMode")}
              value={plan.crop.mode}
              options={[
                { value: "crop", label: t("composition.modeCrop") },
                { value: "canvas", label: t("composition.modeCanvas") },
              ]}
              onChange={(mode) => onPlanChange({
                ...plan,
                crop: {
                  ...plan.crop,
                  mode,
                  scale: mode === "crop" ? Math.min(1, plan.crop.scale) : Math.max(1, plan.crop.scale),
                },
              })}
            />
            <Field label={t("composition.aspect")}>
              <Select
                value={plan.aspect}
                onChange={(event) => onPlanChange({
                  ...plan,
                  aspect: event.target.value as CompositionPlan["aspect"],
                })}
              >
                <option value="free">{t("composition.aspectFree")}</option>
                <option value="1:1">{t("composition.aspectSquare")}</option>
                <option value="3:2">{t("composition.aspectLandscape32")}</option>
                <option value="4:3">{t("composition.aspectLandscape43")}</option>
                <option value="16:9">{t("composition.aspectPanorama")}</option>
                <option value="2:3">{t("composition.aspectPortrait")}</option>
                <option value="custom">{t("composition.aspectCustom")}</option>
              </Select>
            </Field>
            <div className="grid min-w-0 gap-[5px]">
              <div className="grid min-w-0 grid-cols-2 items-end gap-3">
                <Field label={t("composition.width")}>
                  <NumberInput
                    unit="cm"
                    min="0.1"
                    step="any"
                    aria-invalid={sizeError && !plan.widthCm}
                    aria-describedby={sizeError ? sizeMessageId : undefined}
                    value={plan.widthCm ?? ""}
                    onChange={(event) => onPlanChange({
                      ...plan,
                      widthCm: event.target.value === "" ? null : Number(event.target.value),
                    })}
                  />
                </Field>
                <Field label={t("composition.height")}>
                  <NumberInput
                    unit="cm"
                    min="0.1"
                    step="any"
                    aria-invalid={sizeError && !plan.heightCm}
                    aria-describedby={sizeError ? sizeMessageId : undefined}
                    value={plan.heightCm ?? ""}
                    onChange={(event) => onPlanChange({
                      ...plan,
                      heightCm: event.target.value === "" ? null : Number(event.target.value),
                    })}
                  />
                </Field>
              </div>
              {sizeError && (
                <FieldMessage id={sizeMessageId} error>{t("composition.errors.customAspect")}</FieldMessage>
              )}
            </div>
            <Field label={t("composition.grid")}>
              <Select
                value={plan.grid.mode}
                onChange={(event) => onPlanChange({
                  ...plan,
                  grid: { ...plan.grid, mode: event.target.value as GridMode },
                })}
              >
                <option value="thirds">{t("composition.gridThirds")}</option>
                <option value="quarters">{t("composition.gridQuarters")}</option>
                <option value="6x6">{t("composition.gridSix")}</option>
                <option value="8x8">{t("composition.gridEight")}</option>
                <option value="10x10">{t("composition.gridTen")}</option>
                <option value="custom">{t("composition.gridCustom")}</option>
                <option value="metric">{t("composition.gridMetric")}</option>
                <option value="diagonals">{t("composition.gridDiagonals")}</option>
                <option value="none">{t("composition.gridNone")}</option>
              </Select>
            </Field>
            {plan.grid.mode === "custom" && (
              <div className="grid min-w-0 gap-[5px]">
                <div className="flex min-w-0 flex-wrap gap-x-4 gap-y-3">
                  <Stepper
                    label={t("composition.columns")}
                    min={1}
                    max={100}
                    allowOutOfRange
                    invalid={gridError}
                    describedBy={gridError ? gridMessageId : undefined}
                    value={plan.grid.columns}
                    onChange={(columns) => onPlanChange({ ...plan, grid: { ...plan.grid, columns } })}
                  />
                  <Stepper
                    label={t("composition.rows")}
                    min={1}
                    max={100}
                    allowOutOfRange
                    invalid={gridError}
                    describedBy={gridError ? gridMessageId : undefined}
                    value={plan.grid.rows}
                    onChange={(rows) => onPlanChange({ ...plan, grid: { ...plan.grid, rows } })}
                  />
                </div>
                {gridError && (
                  <FieldMessage id={gridMessageId} error>{t("composition.errors.customGrid")}</FieldMessage>
                )}
              </div>
            )}
            {plan.grid.mode === "metric" && (
              <Field label={t("composition.cell")} error={cellError ? t(cellError) : undefined}>
                <NumberInput
                  unit="cm"
                  min="0.1"
                  step="any"
                  value={plan.grid.cellCm ?? ""}
                  onChange={(event) => onPlanChange({
                    ...plan,
                    grid: {
                      ...plan.grid,
                      cellCm: event.target.value === "" ? null : Number(event.target.value),
                    },
                  })}
                />
              </Field>
            )}
            <Disclosure label={t("composition.fineTune")} hint={t("composition.fineTuneHint")}>
              <Slider
                label={t("composition.frameScale")}
                min={plan.crop.mode === "crop" ? 0.25 : 1}
                max={plan.crop.mode === "crop" ? 1 : 2.5}
                step={0.01}
                defaultValue={frameDefaults.scale}
                value={plan.crop.scale}
                onChange={(scale) => onPlanChange({ ...plan, crop: { ...plan.crop, scale } })}
              />
              <Slider
                label={t("composition.horizontalOffset")}
                min={-1}
                max={1}
                step={0.01}
                defaultValue={frameDefaults.offsetX}
                value={plan.crop.offsetX}
                onChange={(offsetX) => onPlanChange({ ...plan, crop: { ...plan.crop, offsetX } })}
              />
              <Slider
                label={t("composition.verticalOffset")}
                min={-1}
                max={1}
                step={0.01}
                defaultValue={frameDefaults.offsetY}
                value={plan.crop.offsetY}
                onChange={(offsetY) => onPlanChange({ ...plan, crop: { ...plan.crop, offsetY } })}
              />
            </Disclosure>
          </div>
        </div>
      </Surface>
    </StepPanel>
  );
}
