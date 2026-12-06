import type { CompositionPlan } from "../../domain";
import { validateCompositionPlan } from "../composition/geometry";

/** The workflow steps, in the order they are worked through. */
export const stepIds = ["images", "composition", "tone", "palette", "paint"] as const;
export type StepId = (typeof stepIds)[number];

/** Addresses of the sections of the earlier single-page layout, and the step each one now opens. */
const legacyAnchors: Record<string, StepId> = {
  "step-images": "images",
  "step-composition": "composition",
  "step-analysis": "images",
  "step-tone-lab": "tone",
  "step-palette": "palette",
  "step-paint-planning": "paint",
};

/** The step a URL hash addresses. Anything unknown, and no hash at all, is the first step. */
export function resolveStep(hash: string): StepId {
  const name = hash.replace(/^#/, "");
  if ((stepIds as readonly string[]).includes(name)) return name as StepId;
  return legacyAnchors[name] ?? "images";
}

export function stepHash(step: StepId): string {
  return `#${step}`;
}

export function stepNumber(step: StepId): number {
  return stepIds.indexOf(step) + 1;
}

export function previousStep(step: StepId): StepId | null {
  return stepIds[stepIds.indexOf(step) - 1] ?? null;
}

export function nextStep(step: StepId): StepId | null {
  return stepIds[stepIds.indexOf(step) + 1] ?? null;
}

export type StepState = "not-started" | "ready" | "working" | "attention" | "complete";

type SummaryLabelKey =
  | "workspace.aspect.free"
  | "workspace.aspect.custom"
  | "workspace.grid.metric"
  | "workspace.grid.diagonals"
  | "workspace.grid.none";

/** A one-line result of a step, as a translation key with its parameters. */
export type StepSummary = {
  key:
    | "workspace.summary.reference"
    | "workspace.summary.artwork"
    | "workspace.summary.bothImages"
    | "workspace.summary.composition"
    | "workspace.summary.colors"
    | "workspace.summary.paints";
  values?: Record<string, string | number>;
  /** Parameters that are translated themselves before they are inserted. */
  labels?: Record<string, SummaryLabelKey>;
};

export type StepStatus = {
  state: StepState;
  summary?: StepSummary;
};

export type StepStateInput = {
  hasReference: boolean;
  hasArtwork: boolean;
  /** Whether one of the images has been analyzed. */
  hasAnalysis: boolean;
  /** An upload or its analysis: running, or ended in a failure. */
  imageWork: "idle" | "working" | "failed";
  composition: CompositionPlan;
  paletteStatus: "idle" | "working" | "error";
  /** Number of colors of the generated palette; null without a palette. */
  paletteColors: number | null;
  paintStatus: "loading" | "ready" | "error";
  paintCount: number;
};

const standardGrids: Partial<Record<CompositionPlan["grid"]["mode"], string>> = {
  thirds: "3 × 3",
  quarters: "4 × 4",
  "6x6": "6 × 6",
  "8x8": "8 × 8",
  "10x10": "10 × 10",
};

function compositionSummaryOf(plan: CompositionPlan): StepSummary {
  const values: Record<string, string | number> = {};
  const labels: Record<string, SummaryLabelKey> = {};

  if (plan.aspect === "free") labels.aspect = "workspace.aspect.free";
  else if (plan.aspect === "custom") labels.aspect = "workspace.aspect.custom";
  else values.aspect = plan.aspect;

  const grid = plan.grid.mode;
  if (grid === "custom") values.grid = `${plan.grid.columns} × ${plan.grid.rows}`;
  else if (grid === "metric") labels.grid = "workspace.grid.metric";
  else if (grid === "diagonals") labels.grid = "workspace.grid.diagonals";
  else if (grid === "none") labels.grid = "workspace.grid.none";
  else values.grid = standardGrids[grid] ?? "";

  return { key: "workspace.summary.composition", values, labels };
}

/** The state and the one-line summary each step shows in the navigation. */
export function deriveStepStates(input: StepStateInput): Record<StepId, StepStatus> {
  const hasImage = input.hasReference || input.hasArtwork;
  const compositionValid = validateCompositionPlan(input.composition).length === 0;
  const hasPalette = input.paletteColors !== null;

  const imagesSummary: StepSummary | undefined = input.hasReference && input.hasArtwork
    ? { key: "workspace.summary.bothImages" }
    : input.hasReference
      ? { key: "workspace.summary.reference" }
      : input.hasArtwork ? { key: "workspace.summary.artwork" } : undefined;

  return {
    images: {
      state: input.imageWork === "working"
        ? "working"
        : input.imageWork === "failed"
          ? "attention"
          : input.hasReference ? "complete" : "not-started",
      summary: imagesSummary,
    },
    composition: {
      state: !compositionValid
        ? "attention"
        : input.hasReference ? "complete" : "not-started",
      summary: compositionValid && input.hasReference ? compositionSummaryOf(input.composition) : undefined,
    },
    tone: {
      state: hasImage && input.hasAnalysis ? "ready" : "not-started",
    },
    palette: {
      state: input.paletteStatus === "working"
        ? "working"
        : input.paletteStatus === "error"
          ? "attention"
          : hasPalette ? "complete" : hasImage ? "ready" : "not-started",
      summary: hasPalette
        ? { key: "workspace.summary.colors", values: { count: input.paletteColors ?? 0 } }
        : undefined,
    },
    paint: {
      state: input.paintStatus === "error"
        ? "attention"
        : input.paintCount === 0
          ? "not-started"
          : hasPalette ? "complete" : "ready",
      summary: input.paintCount > 0
        ? { key: "workspace.summary.paints", values: { count: input.paintCount } }
        : undefined,
    },
  };
}
