import { z } from "zod";
import {
  paletteExtractionSchema,
  paletteSizeSchema,
  type AssetId,
  type AssetRevision,
  type ImageAnalysis,
  type PaletteExtraction,
  type PaletteSize,
} from "../domain";
import { imageAnalysisSchema } from "../domain";
import type { PaletteRegion } from "./palette";
import {
  toneTransformVersion,
  toneVariantParameterBounds,
  toneVariantKeys,
  type ToneVariantKey,
  type ToneVariantParameters,
  type ToneVariantResult,
} from "./tone";

export const workerProtocolVersion = 3 as const;

const analyzePayloadSchema = z.object({
  assetId: z.string().min(1).transform((value) => value as AssetId),
  assetRevision: z.string().min(1).transform((value) => value as AssetRevision),
  source: z.custom<Blob>((value) => value instanceof Blob),
  toneBins: z.literal(5),
  sampleMaxSide: z.number().int().positive().max(4096),
});

const palettePayloadSchema = z.object({
  assetId: z.string().min(1).transform((value) => value as AssetId),
  assetRevision: z.string().min(1).transform((value) => value as AssetRevision),
  source: z.custom<Blob>((value) => value instanceof Blob),
  requestedColors: paletteSizeSchema,
  sampleMaxSide: z.number().int().positive().max(1000),
  activeRegion: z.object({
    x: z.number().finite(),
    y: z.number().finite(),
    width: z.number().positive(),
    height: z.number().positive(),
  }),
  activeAreaKey: z.string().min(1),
});

const toneVariantParametersSchema = z.object({
  exposure: z.number()
    .finite()
    .min(toneVariantParameterBounds["high-key"].exposure.min)
    .max(toneVariantParameterBounds["high-key"].exposure.max),
  contrast: z.number()
    .finite()
    .min(toneVariantParameterBounds["high-key"].contrast.min)
    .max(toneVariantParameterBounds["high-key"].contrast.max),
});

const toneVariantPayloadSchema = z.object({
  assetId: z.string().min(1).transform((value) => value as AssetId),
  assetRevision: z.string().min(1).transform((value) => value as AssetRevision),
  source: z.custom<Blob>((value) => value instanceof Blob),
  variant: z.enum(toneVariantKeys),
  parameters: toneVariantParametersSchema,
  sampleMaxSide: z.number().int().positive().max(2048),
});

export const workerRequestSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("image/analyze"),
    protocolVersion: z.literal(workerProtocolVersion),
    requestId: z.string().min(1),
    payload: analyzePayloadSchema,
  }),
  z.object({
    type: z.literal("palette/extract"),
    protocolVersion: z.literal(workerProtocolVersion),
    requestId: z.string().min(1),
    payload: palettePayloadSchema,
  }),
  z.object({
    type: z.literal("image/tone-variant"),
    protocolVersion: z.literal(workerProtocolVersion),
    requestId: z.string().min(1),
    payload: toneVariantPayloadSchema,
  }),
  z.object({
    type: z.literal("request/cancel"),
    protocolVersion: z.literal(workerProtocolVersion),
    requestId: z.string().min(1),
  }),
]);

export type AnalyzeImageRequest = {
  type: "image/analyze";
  protocolVersion: typeof workerProtocolVersion;
  requestId: string;
  payload: {
    assetId: AssetId;
    assetRevision: AssetRevision;
    source: Blob;
    toneBins: 5;
    sampleMaxSide: number;
  };
};

export type ExtractPaletteRequest = {
  type: "palette/extract";
  protocolVersion: typeof workerProtocolVersion;
  requestId: string;
  payload: {
    assetId: AssetId;
    assetRevision: AssetRevision;
    source: Blob;
    requestedColors: PaletteSize;
    sampleMaxSide: number;
    activeRegion: PaletteRegion;
    activeAreaKey: string;
  };
};

export type ToneVariantRequest = {
  type: "image/tone-variant";
  protocolVersion: typeof workerProtocolVersion;
  requestId: string;
  payload: {
    assetId: AssetId;
    assetRevision: AssetRevision;
    source: Blob;
    variant: ToneVariantKey;
    parameters: ToneVariantParameters;
    sampleMaxSide: number;
  };
};

export type WorkerRequest = AnalyzeImageRequest | {
  type: "request/cancel";
  protocolVersion: typeof workerProtocolVersion;
  requestId: string;
} | ExtractPaletteRequest | ToneVariantRequest;

export type WorkerProgressEvent = {
  type: "progress";
  requestId: string;
  stage: "decode" | "sample" | "analyze" | "quantize" | "map" | "transform";
  completed: number;
  total: number;
};

export type WorkerResultEvent = {
  type: "result";
  requestId: string;
  operation: "image/analyze";
  result: ImageAnalysis;
} | {
  type: "result";
  requestId: string;
  operation: "palette/extract";
  result: PaletteExtraction;
} | {
  type: "result";
  requestId: string;
  operation: "image/tone-variant";
  result: ToneVariantResult;
};

export type WorkerErrorEvent = {
  type: "error";
  requestId: string;
  error: {
    code:
      | "INVALID_INPUT"
      | "UNSUPPORTED_IMAGE"
      | "DECODE_FAILED"
      | "OUT_OF_MEMORY"
      | "CANCELLED"
      | "PROCESSING_FAILED";
    message: string;
    retryable: boolean;
  };
};

export type WorkerEvent = WorkerProgressEvent | WorkerResultEvent | WorkerErrorEvent;

export const workerResultSchemas = {
  "image/analyze": z.object({
    type: z.literal("result"),
    requestId: z.string().min(1),
    operation: z.literal("image/analyze"),
    result: imageAnalysisSchema,
  }),
  "palette/extract": z.object({
    type: z.literal("result"),
    requestId: z.string().min(1),
    operation: z.literal("palette/extract"),
    result: paletteExtractionSchema,
  }),
  "image/tone-variant": z.object({
    type: z.literal("result"),
    requestId: z.string().min(1),
    operation: z.literal("image/tone-variant"),
    result: z.object({
      transformVersion: z.literal(toneTransformVersion),
      variant: z.enum(toneVariantKeys),
      parameters: toneVariantParametersSchema,
      width: z.number().int().positive(),
      height: z.number().int().positive(),
      sourceWidth: z.number().int().positive(),
      sourceHeight: z.number().int().positive(),
      pixels: z.custom<Uint8ClampedArray>((value) => value instanceof Uint8ClampedArray),
      tone: z.object({
        mean: z.number().min(0).max(255),
        bins: z.tuple([
          z.number().int().nonnegative(),
          z.number().int().nonnegative(),
          z.number().int().nonnegative(),
          z.number().int().nonnegative(),
          z.number().int().nonnegative(),
        ]),
        sampleCount: z.number().int().positive(),
        clippedBlack: z.number().int().nonnegative(),
        clippedWhite: z.number().int().nonnegative(),
      }),
    }),
  }),
} as const;
