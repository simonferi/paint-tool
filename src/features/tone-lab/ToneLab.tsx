import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { RotateCcw } from "lucide-react";
import {
  Button,
  Disclosure,
  EmptyState,
  Mount,
  Segmented,
  Slider,
  StatusMessage,
  Surface,
  TextLink,
} from "../../ui";
import { StepPanel } from "../workspace/StepPanel";
import { stepHash } from "../workspace/steps";
import type { AssetRole, ImageAnalysis, Project, ProjectAsset } from "../../domain";
import { assetRevision } from "../../domain";
import { assetStorage } from "../../storage";
import type { ImageProcessingClient } from "../../image-processing/client";
import {
  clampToneVariantParameters,
  getToneVariantParameters,
  toneVariantParameterBounds,
  toneVariantKeys,
  type ToneVariantKey,
  type ToneVariantParameters,
  type ToneVariantResult,
} from "../../image-processing/tone";

type ToneLabProps = {
  project: Project;
  assets: ProjectAsset[];
  analyses: Record<string, ImageAnalysis>;
  client: ImageProcessingClient | null;
};

/** Both previews follow the same fit rule, so the original and the variant are compared at one size. */
const previewFit = "block h-auto max-h-[clamp(9rem,26dvh,18rem)] w-auto max-w-full object-contain";

function formatMean(mean: number) {
  return `${Math.round((mean / 255) * 100)} / 100`;
}

function formatPercent(value: number, total: number) {
  return `${((value / Math.max(1, total)) * 100).toLocaleString(undefined, {
    maximumFractionDigits: 1,
  })}%`;
}

function Histogram({ tone, label }: { tone: ImageAnalysis["tone"] | ToneVariantResult["tone"]; label: string }) {
  const { t } = useTranslation();
  const toneLabels = [
    t("toneLab.binDark"),
    t("toneLab.binMidDark"),
    t("toneLab.binMiddle"),
    t("toneLab.binMidLight"),
    t("toneLab.binLight"),
  ];
  return (
    <div role="group" aria-label={label} className="min-w-0">
      <div aria-hidden="true" className="flex h-11 items-end gap-1 rounded-field bg-sunken p-[6px]">
        {tone.bins.map((count, index) => (
          <div
            key={toneLabels[index]}
            className="min-w-0 flex-1 rounded-t-[3px] bg-strong"
            style={{ height: `${Math.max(4, (count / Math.max(...tone.bins, 1)) * 100)}%` }}
          />
        ))}
      </div>
      <ol
        data-ui="tone-distribution"
        aria-label={t("analysis.toneDistribution")}
        className="type-meta mt-1 grid grid-cols-5 gap-1 text-center text-muted">
        {toneLabels.map((toneLabel, index) => (
          <li key={toneLabel} className="grid min-w-0">
            <span className="min-w-0 break-words">{toneLabel}</span>
            <strong className="font-semibold tabular-nums text-ink">{tone.bins[index]}</strong>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The measurements of one image as a compact row, with its tone distribution beside it. */
function ToneMetrics({
  tone,
  histogramLabel,
}: {
  tone: ImageAnalysis["tone"] | ToneVariantResult["tone"];
  histogramLabel: string;
}) {
  const { t } = useTranslation();
  const value = "font-semibold text-ink";
  return (
    <div data-ui="tone-metrics" className="grid min-w-0 grid-cols-1 gap-2">
      <div className="type-meta flex min-w-0 flex-wrap gap-x-4 gap-y-px tabular-nums text-muted">
        <span>{t("analysis.meanTone")}: <strong className={value}>{formatMean(tone.mean)}</strong></span>
        <span>{t("analysis.analyzedPixels")}: <strong className={value}>{tone.sampleCount}</strong></span>
        {/* On a line of its own, so that the two compared previews keep their charts level. */}
        <span className="basis-full">
          {t("toneLab.clipping")}: <strong className={value}>
            {formatPercent(tone.clippedBlack ?? 0, tone.sampleCount)} {t("toneLab.black")}
            {" · "}
            {formatPercent(tone.clippedWhite ?? 0, tone.sampleCount)} {t("toneLab.white")}
          </strong>
        </span>
      </div>
      <Histogram tone={tone} label={histogramLabel} />
    </div>
  );
}

function VariantCanvas({ result }: { result: ToneVariantResult }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = result.width;
    canvas.height = result.height;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.putImageData(new ImageData(result.pixels, result.width, result.height), 0, 0);
  }, [result]);
  return <canvas ref={canvasRef} className={previewFit} />;
}

export function ToneLab({ project, assets, analyses, client }: ToneLabProps) {
  const { t } = useTranslation();
  const variantsLabelId = useId();
  const availableRoles = useMemo(
    () => (["reference", "artwork"] as const).filter((role) => assets.some((asset) => asset.role === role)),
    [assets],
  );
  const [selectedRole, setSelectedRole] = useState<AssetRole>("reference");
  const [selectedVariant, setSelectedVariant] = useState<ToneVariantKey>("high-key");
  const [variantParameters, setVariantParameters] = useState<
    Record<ToneVariantKey, ToneVariantParameters>
  >(() => Object.fromEntries(
    toneVariantKeys.map((variant) => [variant, getToneVariantParameters(variant)]),
  ) as Record<ToneVariantKey, ToneVariantParameters>);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [variantResult, setVariantResult] = useState<ToneVariantResult | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const asset = assets.find((item) => item.role === selectedRole) ?? assets[0];
  const analysis = asset ? analyses[asset.id] : undefined;
  const selectedParameters = variantParameters[selectedVariant];
  const selectedBounds = toneVariantParameterBounds[selectedVariant];

  useEffect(() => {
    if (availableRoles.length > 0 && !availableRoles.includes(selectedRole)) {
      setSelectedRole(availableRoles[0]);
    }
  }, [availableRoles, selectedRole]);

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    let task: ReturnType<ImageProcessingClient["startToneVariant"]> | null = null;
    setOriginalUrl(null);
    setVariantResult(null);
    setError("");
    if (!asset || !client) return () => { active = false; };

    assetStorage.readAsset(project, asset)
      .then((blob) => {
        if (!active || !blob) return;
        objectUrl = URL.createObjectURL(blob);
        setOriginalUrl(objectUrl);
        task = client.startToneVariant(
          {
            assetId: asset.id,
            assetRevision: assetRevision(asset),
            source: blob,
          },
          selectedVariant,
          selectedParameters,
          (progress) => {
            if (active) setStatus(`${t("progress.transform")} · ${progress.completed}/${progress.total}`);
          },
        );
        return task.result;
      })
      .then((result) => {
        if (active && result) {
          setVariantResult(result);
          setStatus("");
        }
      })
      .catch((processingError: unknown) => {
        if (active) setError(processingError instanceof Error ? processingError.message : t("toneLab.error"));
      });

    return () => {
      active = false;
      task?.cancel();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [
    asset,
    client,
    project,
    selectedParameters,
    selectedVariant,
    t,
  ]);

  const updateParameter = (parameter: keyof ToneVariantParameters, value: number) => {
    setVariantParameters((current) => ({
      ...current,
      [selectedVariant]: clampToneVariantParameters(selectedVariant, {
        ...current[selectedVariant],
        [parameter]: value,
      }),
    }));
  };

  const resetParameters = () => {
    setVariantParameters((current) => ({
      ...current,
      [selectedVariant]: getToneVariantParameters(selectedVariant),
    }));
  };

  const defaultParameters = getToneVariantParameters(selectedVariant);

  const lead = t("toneLab.description");

  if (assets.length === 0) {
    return (
      <StepPanel step="tone" lead={lead}>
        <Surface>
          <EmptyState
            actions={(
              <TextLink href={stepHash("images")}>
                {t("workspace.openStep", { step: t("workspace.steps.images") })}
              </TextLink>
            )}
          >
            {t("toneLab.empty")}
          </EmptyState>
        </Surface>
      </StepPanel>
    );
  }

  return (
    <StepPanel
      step="tone"
      lead={lead}
      status={(
        <>
          {error && <StatusMessage kind="failure">{error}</StatusMessage>}
          <StatusMessage>{status}</StatusMessage>
        </>
      )}
    >
      <Surface>
        <div className="grid min-w-0 grid-cols-1 gap-5">
          <div className="flex min-w-0 flex-wrap items-end gap-x-8 gap-y-4">
            <Segmented
              label={t("toneLab.source")}
              value={asset?.role ?? selectedRole}
              options={(["reference", "artwork"] as const).map((role) => ({
                value: role,
                label: t(role === "reference" ? "roles.reference" : "roles.artwork"),
                disabled: !availableRoles.includes(role),
              }))}
              onChange={setSelectedRole}
            />
            <div className="grid min-w-0 justify-items-start gap-[5px]">
              <span id={variantsLabelId} className="type-label text-ink">{t("toneLab.variants")}</span>
              <div className="flex flex-wrap gap-2" role="group" aria-labelledby={variantsLabelId}>
                {toneVariantKeys.map((variant) => (
                  <button
                    key={variant}
                    type="button"
                    aria-pressed={selectedVariant === variant}
                    onClick={() => setSelectedVariant(variant)}
                    className={`min-h-control cursor-pointer rounded-full border px-4 py-1 transition-colors duration-150 ${
                      selectedVariant === variant
                        ? "border-line-control bg-raised font-bold"
                        : "border-transparent font-medium hover:bg-sunken"
                    }`}
                  >
                    {t(`toneLab.variant.${variant}`)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <Disclosure label={t("toneLab.adjust")} hint={t("toneLab.adjustHint")}>
            <div className="grid min-w-0 gap-x-8 gap-y-4 md:grid-cols-2">
              {(["exposure", "contrast"] as const).map((parameter) => {
                const bounds = selectedBounds[parameter];
                return (
                  <Slider
                    key={parameter}
                    label={t(`toneLab.${parameter}`)}
                    min={bounds.min}
                    max={bounds.max}
                    step={bounds.step}
                    defaultValue={defaultParameters[parameter]}
                    value={selectedParameters[parameter]}
                    onChange={(value) => updateParameter(parameter, value)}
                  />
                );
              })}
            </div>
            <div>
              <Button icon={RotateCcw} onClick={resetParameters}>{t("toneLab.reset")}</Button>
            </div>
          </Disclosure>

          <div className="grid min-w-0 gap-x-8 gap-y-6 lg:grid-cols-2">
            <figure className="grid min-w-0 content-start gap-3">
              <figcaption className="type-subheading text-ink">{t("toneLab.original")}</figcaption>
              <Mount className="grid min-h-36 place-items-center p-3">
                {originalUrl && <img src={originalUrl} alt={t("toneLab.originalAlt")} className={previewFit} />}
              </Mount>
              {analysis && <ToneMetrics tone={analysis.tone} histogramLabel={t("toneLab.originalHistogram")} />}
            </figure>
            <figure className="grid min-w-0 content-start gap-3">
              <figcaption className="type-subheading text-ink">{t(`toneLab.variant.${selectedVariant}`)}</figcaption>
              <Mount className="grid min-h-36 place-items-center p-3">
                {variantResult && <VariantCanvas result={variantResult} />}
              </Mount>
              {variantResult && (
                <ToneMetrics tone={variantResult.tone} histogramLabel={t("toneLab.variantHistogram")} />
              )}
            </figure>
          </div>
          <p className="type-meta max-w-[80ch] text-muted">{t("toneLab.caveat")}</p>
        </div>
      </Surface>
    </StepPanel>
  );
}
