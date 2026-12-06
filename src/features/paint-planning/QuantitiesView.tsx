import { useId } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  EmptyState,
  Field,
  NumberInput,
  Segmented,
  StatusMessage,
  Subheading,
  Swatch,
  TextLink,
} from "../../ui";
import type {
  PaintAmountUnit,
  PaintConsumptionEstimate,
  PaletteExtraction,
  ProjectWorkspace,
} from "../../domain";
import { stepHash } from "../workspace/steps";

function formatNumber(value: number, locale: string, maximumFractionDigits = 1): string {
  return value.toLocaleString(locale, { maximumFractionDigits });
}

const tableHead = "type-label px-3 py-2 text-muted";

function PaletteEstimateTable({
  estimate,
  unit,
  labelledBy,
}: {
  estimate: PaintConsumptionEstimate;
  unit: PaintAmountUnit;
  labelledBy: string;
}) {
  const { t, i18n } = useTranslation();
  return (
    <div className="w-full overflow-x-auto border-y border-line">
      <table aria-labelledby={labelledBy} className="w-full min-w-[28rem] border-collapse text-left tabular-nums">
        <thead>
          <tr className="border-b border-line">
            <th scope="col" className={tableHead}>{t("paint.tableColor")}</th>
            <th scope="col" className={`${tableHead} text-right`}>{t("paint.tableArea")}</th>
            <th scope="col" className={`${tableHead} text-right`}>{t("paint.tableEstimated")} ({unit})</th>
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
              <td className="px-3 py-2 text-right text-muted">{formatNumber(row.areaPercent, i18n.language)}%</td>
              <td className="px-3 py-2 text-right font-semibold">{formatNumber(row.quantity, i18n.language, 2)}</td>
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
  labelledBy,
}: {
  estimate: PaintConsumptionEstimate;
  unit: PaintAmountUnit;
  labelledBy: string;
}) {
  const { t, i18n } = useTranslation();
  return (
    <div className="w-full overflow-x-auto border-y border-line">
      <table aria-labelledby={labelledBy} className="w-full min-w-[32rem] border-collapse text-left tabular-nums">
        <thead>
          <tr className="border-b border-line">
            <th scope="col" className={tableHead}>{t("paint.tablePaint")}</th>
            <th scope="col" className={tableHead}>{t("paint.tableCode")}</th>
            <th scope="col" className={`${tableHead} text-right`}>{t("paint.tableEstimated")} ({unit})</th>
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
              <td className="px-3 py-2 text-right font-semibold">{formatNumber(quantity, i18n.language, 2)}</td>
              <td className="px-3 py-2 text-right text-muted">{formatNumber(percentOfTotal, i18n.language)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * The planned total and its unit, then the amount for each palette color and
 * the amount of each paint. What is missing is said in place of its table.
 */
export function QuantitiesView({
  palette,
  estimate,
  loading,
  hasPaints,
  totalAmount,
  validAmount,
  unit,
  mixingModel,
  onTotalAmountChange,
  onUnitChange,
  onOpenInventory,
}: {
  palette: PaletteExtraction | null;
  /** Null until a palette and a valid amount exist. */
  estimate: PaintConsumptionEstimate | null;
  loading: boolean;
  hasPaints: boolean;
  totalAmount: string;
  validAmount: boolean;
  unit: PaintAmountUnit;
  mixingModel: ProjectWorkspace["paint"]["mixingModel"];
  onTotalAmountChange: (totalAmount: string) => void;
  onUnitChange: (unit: PaintAmountUnit) => void;
  onOpenInventory: () => void;
}) {
  const { t } = useTranslation();
  const paletteHeadingId = useId();
  const paintHeadingId = useId();
  const typedInvalid = totalAmount.trim() !== "" && !validAmount;
  const mixesMissing = estimate !== null && estimate.unmatchedPaletteNumbers.length > 0;
  const densityMissing = estimate !== null && estimate.missingDensityPaletteNumbers.length > 0;

  return (
    <div data-ui="quantities" className="grid min-w-0 grid-cols-1 gap-6">
      <div className="grid min-w-0 gap-3">
        <div className="flex min-w-0 flex-wrap items-start gap-x-6 gap-y-4">
          <Field
            label={t("paint.totalAmount")}
            error={typedInvalid ? t("paint.amountInvalid") : undefined}
            className="w-[16rem] max-w-full"
          >
            <NumberInput
              unit={unit}
              min="0"
              step="any"
              inputMode="decimal"
              value={totalAmount}
              onChange={(event) => onTotalAmountChange(event.target.value)}
            />
          </Field>
          <Segmented
            label={t("paint.amountUnit")}
            value={unit}
            options={[
              { value: "g", label: t("paint.grams") },
              { value: "ml", label: t("paint.millilitres") },
            ]}
            onChange={onUnitChange}
          />
        </div>
        <p className="type-meta max-w-[80ch] text-muted">{t("paint.consumptionDescription")}</p>
      </div>

      {!palette ? (
        <EmptyState
          actions={(
            <TextLink href={stepHash("palette")}>
              {t("workspace.openStep", { step: t("workspace.steps.palette") })}
            </TextLink>
          )}
        >
          {t("paint.makePaletteForPaint")}
        </EmptyState>
      ) : (
        <>
          <section aria-labelledby={paletteHeadingId} className="grid min-w-0 grid-cols-1 gap-3">
            <Subheading id={paletteHeadingId}>{t("paint.paletteAmountHeading")}</Subheading>
            {estimate
              ? <PaletteEstimateTable estimate={estimate} unit={unit} labelledBy={paletteHeadingId} />
              : <EmptyState>{t("paint.amountInvalid")}</EmptyState>}
          </section>

          <section aria-labelledby={paintHeadingId} className="grid min-w-0 grid-cols-1 gap-3">
            <Subheading id={paintHeadingId}>{t("paint.paintAmountHeading")}</Subheading>
            {!estimate ? (
              <EmptyState>{t("paint.amountInvalid")}</EmptyState>
            ) : loading ? (
              <p className="text-muted">{t("paint.inventoryPending")}</p>
            ) : !hasPaints ? (
              <EmptyState actions={<Button onClick={onOpenInventory}>{t("paint.tabInventory")}</Button>}>
                {t("paint.addPaintsForTotal")}
              </EmptyState>
            ) : mixesMissing || densityMissing ? (
              <div className="grid min-w-0 gap-1">
                {mixesMissing && <EmptyState>{t("paint.missingMixes")}</EmptyState>}
                {densityMissing && <EmptyState>{t("paint.missingDensity")}</EmptyState>}
              </div>
            ) : (
              <PaintDemandTable estimate={estimate} unit={unit} labelledBy={paintHeadingId} />
            )}
          </section>

          <div className="grid min-w-0 justify-items-start gap-2">
            {estimate && <p className="type-meta max-w-[80ch] text-muted">{t("paint.rounding")}</p>}
            <StatusMessage kind="warning">
              {t(mixingModel === "kubelka-munk" ? "paint.kubelkaMunkCaveat" : "paint.caveat")}
            </StatusMessage>
          </div>
        </>
      )}
    </div>
  );
}
