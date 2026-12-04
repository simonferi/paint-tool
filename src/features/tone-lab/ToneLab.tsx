import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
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
    <div aria-label={label} className="mt-3">
      <div className="flex h-20 items-end gap-1 rounded-lg bg-stone-100 px-2 py-2">
        {tone.bins.map((count, index) => (
          <div
            key={toneLabels[index]}
            className="min-w-0 flex-1 rounded-t bg-emerald-700/80"
            style={{ height: `${Math.max(4, (count / Math.max(...tone.bins, 1)) * 100)}%` }}
            title={`${toneLabels[index]}: ${count}`}
          />
        ))}
      </div>
      <div className="mt-1 grid grid-cols-5 text-center text-[10px] text-stone-500">
        {toneLabels.map((toneLabel) => <span key={toneLabel}>{toneLabel}</span>)}
      </div>
    </div>
  );
}

function ToneMetrics({ tone }: { tone: ImageAnalysis["tone"] | ToneVariantResult["tone"] }) {
  const { t } = useTranslation();
  return (
    <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-stone-600">
      <span>{t("analysis.meanTone")}: <strong className="text-stone-800">{formatMean(tone.mean)}</strong></span>
      <span>{t("analysis.analyzedPixels")}: <strong className="text-stone-800">{tone.sampleCount}</strong></span>
      <span className="col-span-2">
        {t("toneLab.clipping")}: <strong className="text-stone-800">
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

  const updateParameter = (parameter: keyof ToneVariantParameters, value: string) => {
    setVariantParameters((current) => ({
      ...current,
      [selectedVariant]: clampToneVariantParameters(selectedVariant, {
        ...current[selectedVariant],
        [parameter]: Number(value),
      }),
    }));
  };

  const resetParameters = () => {
    setVariantParameters((current) => ({
      ...current,
      [selectedVariant]: getToneVariantParameters(selectedVariant),
    }));
  };

  if (assets.length === 0) {
    return <p className="text-sm text-stone-500">{t("toneLab.empty")}</p>;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-700">{t("toneLab.eyebrow")}</p>
          <h2 id="tone-lab-heading" className="mt-2 text-xl font-semibold">{t("toneLab.heading")}</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-500">{t("toneLab.description")}</p>
        </div>
        <label className="grid gap-1 text-xs font-medium text-stone-600">
          {t("toneLab.source")}
          <select
            value={asset?.role ?? selectedRole}
            onChange={(event) => setSelectedRole(event.target.value as AssetRole)}
            className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm"
          >
            {availableRoles.map((role) => <option key={role} value={role}>{t(role === "reference" ? "roles.reference" : "roles.artwork")}</option>)}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label={t("toneLab.variants")}>
        {toneVariantKeys.map((variant) => (
          <button
            key={variant}
            type="button"
            aria-pressed={selectedVariant === variant}
            onClick={() => setSelectedVariant(variant)}
            className={`rounded-full border px-3 py-2 text-xs font-semibold ${
              selectedVariant === variant
                ? "border-emerald-700 bg-emerald-800 text-white"
                : "border-stone-200 bg-white text-stone-700 hover:border-emerald-300"
            }`}
          >
            {t(`toneLab.variant.${variant}`)}
          </button>
        ))}
      </div>
      <div className="rounded-xl border border-stone-200 bg-stone-50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-stone-800">{t("toneLab.controls")}</h3>
          <button
            type="button"
            onClick={resetParameters}
            className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:border-emerald-300"
          >
            {t("toneLab.reset")}
          </button>
        </div>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {(["exposure", "contrast"] as const).map((parameter) => {
            const bounds = selectedBounds[parameter];
            const value = selectedParameters[parameter];
            return (
              <label key={parameter} className="grid gap-2 text-xs font-medium text-stone-600">
                <span className="flex justify-between gap-3">
                  <span>{t(`toneLab.${parameter}`)}</span>
                  <output>{value.toFixed(2)}</output>
                </span>
                <input
                  type="range"
                  min={bounds.min}
                  max={bounds.max}
                  step={bounds.step}
                  value={value}
                  aria-label={t(`toneLab.${parameter}`)}
                  onChange={(event) => updateParameter(parameter, event.target.value)}
                  className="accent-emerald-700"
                />
              </label>
            );
          })}
        </div>
      </div>
      {status && <p role="status" className="text-xs text-stone-500">{status}</p>}
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        <figure className="rounded-xl border border-stone-200 bg-white p-4">
          <figcaption className="text-sm font-semibold">{t("toneLab.original")}</figcaption>
          <div className="mt-3 grid min-h-56 place-items-center rounded-lg bg-stone-100 p-3">
            {originalUrl && <img src={originalUrl} alt={t("toneLab.originalAlt")} className="block h-auto max-h-72 w-auto max-w-full object-contain" />}
          </div>
          {analysis && <><ToneMetrics tone={analysis.tone} /><Histogram tone={analysis.tone} label={t("toneLab.originalHistogram")} /></>}
        </figure>
        <figure className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
          <figcaption className="text-sm font-semibold">{t(`toneLab.variant.${selectedVariant}`)}</figcaption>
          <div className="mt-3 grid min-h-56 place-items-center rounded-lg bg-stone-100 p-3">
            {variantResult && <VariantCanvas result={variantResult} />}
          </div>
          {variantResult && <><ToneMetrics tone={variantResult.tone} /><Histogram tone={variantResult.tone} label={t("toneLab.variantHistogram")} /></>}
        </figure>
      </div>
      <p className="text-xs leading-5 text-stone-500">{t("toneLab.caveat")}</p>
    </div>
  );
}
