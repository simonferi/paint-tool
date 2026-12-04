import { describe, expect, it } from "vitest";
import {
  applyToneVariantRgba,
  clampToneVariantParameters,
  getToneVariantParameters,
  validateToneVariantParameters,
} from "./tone";

describe("tone variants", () => {
  it("preserves the default preset parameters", () => {
    expect(getToneVariantParameters("high-key")).toEqual({ exposure: 0.18, contrast: 0.82 });
    expect(getToneVariantParameters("low-key")).toEqual({ exposure: -0.18, contrast: 0.82 });
    expect(getToneVariantParameters("soft")).toEqual({ exposure: 0.04, contrast: 0.65 });
    expect(getToneVariantParameters("dramatic")).toEqual({ exposure: 0, contrast: 1.45 });
  });

  it("clamps invalid parameters to finite bounded values and validates them", () => {
    expect(clampToneVariantParameters("soft", { exposure: -4, contrast: 4 })).toEqual({
      exposure: -1,
      contrast: 2,
    });
    expect(clampToneVariantParameters("soft", { exposure: Number.NaN, contrast: Number.POSITIVE_INFINITY }))
      .toEqual({ exposure: 0.04, contrast: 0.65 });
    expect(validateToneVariantParameters("soft", { exposure: 1, contrast: 0 })).toBe(true);
    expect(validateToneVariantParameters("soft", { exposure: 1.01, contrast: 0.5 })).toBe(false);
  });

  it("brightens high-key and darkens low-key without changing alpha", () => {
    const source = new Uint8ClampedArray([32, 96, 160, 128]);
    const highKey = applyToneVariantRgba(source, "high-key");
    const lowKey = applyToneVariantRgba(source, "low-key");

    expect(highKey[0]).toBeGreaterThan(source[0]);
    expect(highKey[1]).toBeGreaterThan(source[1]);
    expect(lowKey[0]).toBeLessThan(source[0]);
    expect(lowKey[1]).toBeLessThan(source[1]);
    expect(highKey[3]).toBe(128);
    expect(lowKey[3]).toBe(128);
  });

  it("keeps a neutral midpoint stable for contrast-only dramatic transforms", () => {
    const source = new Uint8ClampedArray([128, 128, 128, 255]);
    expect(applyToneVariantRgba(source, "dramatic")).toEqual(source);
  });

  it("clips values to the display range", () => {
    const source = new Uint8ClampedArray([0, 0, 0, 255]);
    const result = applyToneVariantRgba(source, "low-key");
    expect(result).toEqual(new Uint8ClampedArray([0, 0, 0, 255]));
  });

  it("applies user parameters while preserving alpha", () => {
    const source = new Uint8ClampedArray([64, 128, 192, 77]);
    const result = applyToneVariantRgba(source, "soft", { exposure: 0.2, contrast: 1 });

    expect(result).toEqual(new Uint8ClampedArray([115, 179, 243, 77]));
  });
});
