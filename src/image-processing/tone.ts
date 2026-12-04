import { analyzeTonePixels, type ToneMetrics } from "./analysis";

export const toneTransformVersion = 1 as const;

export const toneVariantKeys = ["high-key", "low-key", "soft", "dramatic"] as const;
export type ToneVariantKey = (typeof toneVariantKeys)[number];

export type ToneVariantParameters = {
  exposure: number;
  contrast: number;
};

export type ToneVariantParameterBounds = {
  min: number;
  max: number;
  step: number;
};

const defaultToneVariantParameters: Readonly<Record<ToneVariantKey, ToneVariantParameters>> = {
  "high-key": { exposure: 0.18, contrast: 0.82 },
  "low-key": { exposure: -0.18, contrast: 0.82 },
  soft: { exposure: 0.04, contrast: 0.65 },
  dramatic: { exposure: 0, contrast: 1.45 },
};

export const toneVariantParameterBounds: Readonly<
  Record<ToneVariantKey, Readonly<Record<keyof ToneVariantParameters, ToneVariantParameterBounds>>>
> = {
  "high-key": {
    exposure: { min: -1, max: 1, step: 0.01 },
    contrast: { min: 0, max: 2, step: 0.01 },
  },
  "low-key": {
    exposure: { min: -1, max: 1, step: 0.01 },
    contrast: { min: 0, max: 2, step: 0.01 },
  },
  soft: {
    exposure: { min: -1, max: 1, step: 0.01 },
    contrast: { min: 0, max: 2, step: 0.01 },
  },
  dramatic: {
    exposure: { min: -1, max: 1, step: 0.01 },
    contrast: { min: 0, max: 2, step: 0.01 },
  },
};

function clampParameter(value: number | undefined, bounds: ToneVariantParameterBounds, fallback: number) {
  const safeValue = typeof value === "number" && Number.isFinite(value) ? value : fallback;
  return Math.min(bounds.max, Math.max(bounds.min, safeValue));
}

export function clampToneVariantParameters(
  variant: ToneVariantKey,
  parameters?: Partial<ToneVariantParameters>,
): ToneVariantParameters {
  const defaults = defaultToneVariantParameters[variant];
  const bounds = toneVariantParameterBounds[variant];
  return {
    exposure: clampParameter(parameters?.exposure, bounds.exposure, defaults.exposure),
    contrast: clampParameter(parameters?.contrast, bounds.contrast, defaults.contrast),
  };
}

export function validateToneVariantParameters(
  variant: ToneVariantKey,
  parameters: unknown,
): parameters is ToneVariantParameters {
  if (!parameters || typeof parameters !== "object") {
    return false;
  }
  const candidate = parameters as Partial<ToneVariantParameters>;
  const bounds = toneVariantParameterBounds[variant];
  return (
    typeof candidate.exposure === "number"
    && Number.isFinite(candidate.exposure)
    && candidate.exposure >= bounds.exposure.min
    && candidate.exposure <= bounds.exposure.max
    && typeof candidate.contrast === "number"
    && Number.isFinite(candidate.contrast)
    && candidate.contrast >= bounds.contrast.min
    && candidate.contrast <= bounds.contrast.max
  );
}

export function getToneVariantParameters(
  variant: ToneVariantKey,
  parameters?: Partial<ToneVariantParameters>,
): ToneVariantParameters {
  return clampToneVariantParameters(variant, parameters);
}

export function applyToneVariantRgba(
  pixels: Uint8ClampedArray,
  variant: ToneVariantKey,
  parameters?: Partial<ToneVariantParameters>,
): Uint8ClampedArray {
  if (pixels.length % 4 !== 0) {
    throw new Error("A tónusváltozathoz érvényes RGBA képadat szükséges.");
  }
  const { exposure, contrast } = getToneVariantParameters(variant, parameters);
  const result = new Uint8ClampedArray(pixels.length);
  for (let index = 0; index < pixels.length; index += 4) {
    for (let channel = 0; channel < 3; channel += 1) {
      const normalized = pixels[index + channel] / 255;
      const transformed = (normalized - 0.5) * contrast + 0.5 + exposure;
      result[index + channel] = Math.round(Math.min(1, Math.max(0, transformed)) * 255);
    }
    result[index + 3] = pixels[index + 3];
  }
  return result;
}

export type ToneVariantResult = {
  transformVersion: typeof toneTransformVersion;
  variant: ToneVariantKey;
  parameters: ToneVariantParameters;
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
  pixels: Uint8ClampedArray;
  tone: ToneMetrics;
};

export async function transformImageBlob(
  blob: Blob,
  variant: ToneVariantKey,
  sampleMaxSide: number,
  onProgress?: (stage: "decode" | "sample" | "transform", completed: number, total: number) => void,
  parameters?: Partial<ToneVariantParameters>,
): Promise<ToneVariantResult> {
  if (typeof createImageBitmap !== "function" || typeof OffscreenCanvas === "undefined") {
    throw new Error("A böngésző nem támogatja a háttérben futó képelemzést.");
  }

  onProgress?.("decode", 0, 1);
  const bitmap = await createImageBitmap(blob);
  try {
    onProgress?.("decode", 1, 1);
    const scale = Math.min(1, sampleMaxSide / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) {
      throw new Error("A háttérben futó képelemzéshez nem érhető el 2D canvas.");
    }
    context.drawImage(bitmap, 0, 0, width, height);
    onProgress?.("sample", 1, 1);
    const sourcePixels = context.getImageData(0, 0, width, height).data;
    onProgress?.("transform", 0, 1);
    const normalizedParameters = getToneVariantParameters(variant, parameters);
    const pixels = applyToneVariantRgba(sourcePixels, variant, normalizedParameters);
    onProgress?.("transform", 1, 1);
    return {
      transformVersion: toneTransformVersion,
      variant,
      parameters: normalizedParameters,
      width,
      height,
      sourceWidth: bitmap.width,
      sourceHeight: bitmap.height,
      pixels,
      tone: analyzeTonePixels(pixels),
    };
  } finally {
    bitmap.close();
  }
}
