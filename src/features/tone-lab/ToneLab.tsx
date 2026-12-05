import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { RotateCcw } from "lucide-react";
import { Button, Heading, Mount, SectionHeader, Segmented, Slider, StatusMessage } from "../../ui";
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
    <div aria-label={label}>
      <div className="flex h-20 items-end gap-1 rounded-field bg-sunken p-2">
        {tone.bins.map((count, index) => (
          <div
            key={toneLabels[index]}
            className="min-w-0 flex-1 rounded-t-[3px] bg-strong"
            style={{ height: `${Math.max(4, (count / Math.max(...tone.bins, 1)) * 100)}%` }}
            title={`${toneLabels[index]}: ${count}`}
          />
        ))}
      </div>
      <div className="type-meta mt-1 grid grid-cols-5 gap-1 text-center text-muted">
        {toneLabels.map((toneLabel) => <span key={toneLabel} className="min-w-0 break-words">{toneLabel}</span>)}
      </div>
    </div>
  );
}

function ToneMetrics({ tone }: { tone: ImageAnalysis["tone"] | ToneVariantResult["tone"] }) {
  const { t } = useTranslation();
  return (
    <div className="grid gap-x-6 gap-y-1 tabular-nums text-muted sm:grid-cols-2">
      <span>{t("analysis.meanTone")}: <strong className="font-semibold text-ink">{formatMean(tone.mean)}</strong></span>
      <span>{t("analysis.analyzedPixels")}: <strong className="font-semibold text-ink">{tone.sampleCount}</strong></span>
      <span className="sm:col-span-2">
        {t("toneLab.clipping")}: <strong className="font-semibold text-ink">
          {formatPercent(tone.clippedBlack ?? 0, tone.sampleCount)} {t("toneLab.black")}
          {" · "}
          {formatPercent(tone.clippedWhite ?? 0, tone.sampleCount)} {t("toneLab.white")}
        </strong>
      </span>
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
  return <canvas ref={canvasRef} className="block h-auto max-h-72 w-auto max-w-full object-contain" />;
}

export function ToneLab({ project, assets, analyses, client }: ToneLabProps) {
  const { t } = useTranslation();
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

  if (assets.length === 0) {
    return (
      <div className="grid gap-4">
        <SectionHeader id="tone-lab-heading" title={t("toneLab.heading")} description={t("toneLab.description")} />
        <p className="text-muted">{t("toneLab.empty")}</p>
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      <SectionHeader
        id="tone-lab-heading"
        title={t("toneLab.heading")}
        description={t("toneLab.description")}
        actions={(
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
        )}
      />
      <div className="flex flex-wrap gap-2" role="group" aria-label={t("toneLab.variants")}>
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
      <div className="grid gap-4 border-t border-line pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Heading level={3}>{t("toneLab.controls")}</Heading>
          <Button icon={RotateCcw} onClick={resetParameters}>{t("toneLab.reset")}</Button>
        </div>
        <div className="grid gap-x-6 gap-y-4 md:grid-cols-2">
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
      </div>
      {status && <StatusMessage>{status}</StatusMessage>}
      {error && <StatusMessage kind="failure">{error}</StatusMessage>}
      <div className="grid gap-6 border-t border-line pt-5 lg:grid-cols-2">
        <figure className="grid min-w-0 content-start gap-3">
          <figcaption className="type-subheading text-ink">{t("toneLab.original")}</figcaption>
          <Mount className="grid min-h-56 place-items-center p-3">
            {originalUrl && <img src={originalUrl} alt={t("toneLab.originalAlt")} className="block h-auto max-h-72 w-auto max-w-full object-contain" />}
          </Mount>
          {analysis && <><ToneMetrics tone={analysis.tone} /><Histogram tone={analysis.tone} label={t("toneLab.originalHistogram")} /></>}
        </figure>
        <figure className="grid min-w-0 content-start gap-3">
          <figcaption className="type-subheading text-ink">{t(`toneLab.variant.${selectedVariant}`)}</figcaption>
          <Mount className="grid min-h-56 place-items-center p-3">
            {variantResult && <VariantCanvas result={variantResult} />}
          </Mount>
          {variantResult && <><ToneMetrics tone={variantResult.tone} /><Histogram tone={variantResult.tone} label={t("toneLab.variantHistogram")} /></>}
        </figure>
      </div>
      <p className="type-meta text-muted">{t("toneLab.caveat")}</p>
    </div>
  );
}
