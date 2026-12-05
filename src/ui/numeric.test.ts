import { describe, expect, it } from "vitest";
import { clampToRange, fillFraction, parseNumericInput, stepDecimals, stepValue } from "./numeric";

describe("clampToRange", () => {
  it("keeps a value inside the range", () => {
    expect(clampToRange(0.5, 0.25, 1)).toBe(0.5);
  });

  it("raises a value below the range to the lower limit", () => {
    expect(clampToRange(0.1, 0.25, 1)).toBe(0.25);
    expect(clampToRange(-5, -1, 1)).toBe(-1);
  });

  it("lowers a value above the range to the upper limit", () => {
    expect(clampToRange(3, 0.25, 1)).toBe(1);
  });

  it("returns the limits unchanged", () => {
    expect(clampToRange(0.25, 0.25, 1)).toBe(0.25);
    expect(clampToRange(1, 0.25, 1)).toBe(1);
  });

  it("treats a value that is not a number as the lower limit", () => {
    expect(clampToRange(Number.NaN, 1, 100)).toBe(1);
  });
});

describe("fillFraction", () => {
  it("is the position of the value in the range", () => {
    expect(fillFraction(25, 0, 100)).toBe(0.25);
    expect(fillFraction(0, -1, 1)).toBe(0.5);
  });

  it("is 0 and 1 at the limits and beyond them", () => {
    expect(fillFraction(0.25, 0.25, 1)).toBe(0);
    expect(fillFraction(1, 0.25, 1)).toBe(1);
    expect(fillFraction(-3, 0, 100)).toBe(0);
    expect(fillFraction(300, 0, 100)).toBe(1);
  });

  it("is 0 for an empty range", () => {
    expect(fillFraction(5, 5, 5)).toBe(0);
  });
});

describe("parseNumericInput", () => {
  it("reads integers and decimals, with a point or a comma", () => {
    expect(parseNumericInput("12")).toBe(12);
    expect(parseNumericInput(" 0.5 ")).toBe(0.5);
    expect(parseNumericInput("0,5")).toBe(0.5);
    expect(parseNumericInput("-1")).toBe(-1);
  });

  it("rejects text that is not a number", () => {
    expect(parseNumericInput("")).toBeNull();
    expect(parseNumericInput("abc")).toBeNull();
    expect(parseNumericInput("1e999")).toBeNull();
    expect(parseNumericInput("-")).toBeNull();
  });
});

describe("stepValue", () => {
  it("moves by one whole step", () => {
    expect(stepValue(4, 1, { min: 1, max: 100 })).toBe(5);
    expect(stepValue(4, -1, { min: 1, max: 100 })).toBe(3);
  });

  it("stops at both limits", () => {
    expect(stepValue(100, 1, { min: 1, max: 100 })).toBe(100);
    expect(stepValue(1, -1, { min: 1, max: 100 })).toBe(1);
  });

  it("steps by fractions without floating-point noise", () => {
    expect(stepValue(0.1, 1, { min: 0, max: 1, step: 0.2 })).toBe(0.3);
    expect(stepValue(0.3, -1, { min: 0, max: 1, step: 0.01 })).toBe(0.29);
    expect(stepDecimals(0.01)).toBe(2);
    expect(stepDecimals(1)).toBe(0);
  });

  it("starts from the lower limit when the value is not a number", () => {
    expect(stepValue(Number.NaN, 1, { min: 1, max: 100 })).toBe(2);
  });
});
