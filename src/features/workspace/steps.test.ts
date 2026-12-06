import { describe, expect, it } from "vitest";
import { defaultCompositionPlan, type CompositionPlan } from "../../domain";
import {
  deriveStepStates,
  nextStep,
  previousStep,
  resolveStep,
  stepIds,
  stepNumber,
  type StepId,
  type StepState,
  type StepStateInput,
} from "./steps";

const empty: StepStateInput = {
  hasReference: false,
  hasArtwork: false,
  hasAnalysis: false,
  imageWork: "idle",
  composition: defaultCompositionPlan,
  paletteStatus: "idle",
  paletteColors: null,
  paintStatus: "ready",
  paintCount: 0,
};

const withReference: StepStateInput = { ...empty, hasReference: true, hasAnalysis: true };

const invalidGrid: CompositionPlan = {
  ...defaultCompositionPlan,
  grid: { ...defaultCompositionPlan.grid, mode: "custom", columns: 0 },
};

describe("resolveStep", () => {
  it.each(stepIds.map((step) => [`#${step}`, step] as const))("opens %s as its step", (hash, step) => {
    expect(resolveStep(hash)).toBe(step);
  });

  it.each([
    ["#step-images", "images"],
    ["#step-composition", "composition"],
    ["#step-analysis", "images"],
    ["#step-tone-lab", "tone"],
    ["#step-palette", "palette"],
    ["#step-paint-planning", "paint"],
  ] as const)("opens the earlier address %s as %s", (hash, step) => {
    expect(resolveStep(hash)).toBe(step);
  });

  it("opens the first step for an unknown address", () => {
    expect(resolveStep("#settings")).toBe("images");
  });

  it("opens the first step without an address", () => {
    expect(resolveStep("")).toBe("images");
  });
});

describe("step order", () => {
  it("numbers the steps from one", () => {
    expect(stepIds.map(stepNumber)).toEqual([1, 2, 3, 4, 5]);
  });

  it("has no step before the first and none after the last", () => {
    expect(previousStep("images")).toBeNull();
    expect(nextStep("images")).toBe("composition");
    expect(previousStep("paint")).toBe("palette");
    expect(nextStep("paint")).toBeNull();
  });
});

describe("deriveStepStates", () => {
  const cases: Array<[string, StepId, StepStateInput, StepState]> = [
    ["no reference image", "images", empty, "not-started"],
    ["only a work in progress", "images", { ...empty, hasArtwork: true }, "not-started"],
    ["an upload running", "images", { ...withReference, imageWork: "working" }, "working"],
    ["a failed upload", "images", { ...withReference, imageWork: "failed" }, "attention"],
    ["a reference image", "images", withReference, "complete"],

    ["no reference image", "composition", empty, "not-started"],
    ["an invalid setting", "composition", { ...withReference, composition: invalidGrid }, "attention"],
    ["an invalid setting and no image", "composition", { ...empty, composition: invalidGrid }, "attention"],
    ["a reference image and valid settings", "composition", withReference, "complete"],

    ["no image", "tone", empty, "not-started"],
    ["an image that is not analyzed yet", "tone", { ...empty, hasReference: true }, "not-started"],
    ["an analyzed image", "tone", withReference, "ready"],
    ["an analyzed work in progress", "tone", { ...empty, hasArtwork: true, hasAnalysis: true }, "ready"],

    ["no image", "palette", empty, "not-started"],
    ["an image and no palette", "palette", withReference, "ready"],
    ["extraction running", "palette", { ...withReference, paletteStatus: "working" }, "working"],
    ["extraction failed", "palette", { ...withReference, paletteStatus: "error" }, "attention"],
    ["a palette", "palette", { ...withReference, paletteColors: 6 }, "complete"],

    ["no paints", "paint", { ...withReference, paletteColors: 6 }, "not-started"],
    ["paints and no palette", "paint", { ...withReference, paintCount: 3 }, "ready"],
    ["an inventory that failed to load", "paint", { ...withReference, paintStatus: "error" }, "attention"],
    ["paints and a palette", "paint", { ...withReference, paletteColors: 6, paintCount: 3 }, "complete"],
  ];

  it.each(cases)("with %s, %s is %s", (_, step, input, state) => {
    expect(deriveStepStates(input)[step].state).toBe(state);
  });

  it("never marks the tone step complete", () => {
    const everything = { ...withReference, hasArtwork: true, paletteColors: 6, paintCount: 3 };
    expect(deriveStepStates(everything).tone.state).toBe("ready");
  });

  it("summarizes which images exist", () => {
    expect(deriveStepStates(empty).images.summary).toBeUndefined();
    expect(deriveStepStates(withReference).images.summary).toEqual({ key: "workspace.summary.reference" });
    expect(deriveStepStates({ ...empty, hasArtwork: true }).images.summary)
      .toEqual({ key: "workspace.summary.artwork" });
    expect(deriveStepStates({ ...withReference, hasArtwork: true }).images.summary)
      .toEqual({ key: "workspace.summary.bothImages" });
  });

  it("summarizes the aspect ratio and the grid of a valid composition", () => {
    expect(deriveStepStates(withReference).composition.summary).toEqual({
      key: "workspace.summary.composition",
      values: { grid: "3 × 3" },
      labels: { aspect: "workspace.aspect.free" },
    });
    const custom: CompositionPlan = {
      ...defaultCompositionPlan,
      aspect: "3:2",
      grid: { ...defaultCompositionPlan.grid, mode: "custom", columns: 10, rows: 6 },
    };
    expect(deriveStepStates({ ...withReference, composition: custom }).composition.summary).toEqual({
      key: "workspace.summary.composition",
      values: { aspect: "3:2", grid: "10 × 6" },
      labels: {},
    });
    const metric: CompositionPlan = {
      ...defaultCompositionPlan,
      aspect: "custom",
      widthCm: 30,
      heightCm: 40,
      grid: { ...defaultCompositionPlan.grid, mode: "metric", cellCm: 5 },
    };
    expect(deriveStepStates({ ...withReference, composition: metric }).composition.summary?.labels)
      .toEqual({ aspect: "workspace.aspect.custom", grid: "workspace.grid.metric" });
  });

  it("gives no composition summary without a reference image or with an invalid setting", () => {
    expect(deriveStepStates(empty).composition.summary).toBeUndefined();
    expect(deriveStepStates({ ...withReference, composition: invalidGrid }).composition.summary).toBeUndefined();
  });

  it("summarizes the palette and the inventory by their counts", () => {
    const states = deriveStepStates({ ...withReference, paletteColors: 6, paintCount: 36 });
    expect(states.palette.summary).toEqual({ key: "workspace.summary.colors", values: { count: 6 } });
    expect(states.paint.summary).toEqual({ key: "workspace.summary.paints", values: { count: 36 } });
    expect(deriveStepStates(withReference).palette.summary).toBeUndefined();
    expect(deriveStepStates(withReference).paint.summary).toBeUndefined();
  });
});
