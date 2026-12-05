/** Limits a value to the range. A value that is not a number becomes the lower limit. */
export function clampToRange(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/** Position of a value in its range, from 0 to 1. */
export function fillFraction(value: number, min: number, max: number): number {
  if (!(max > min)) return 0;
  return (clampToRange(value, min, max) - min) / (max - min);
}

/** Reads a typed number; anything that is not a finite number is null. */
export function parseNumericInput(text: string): number | null {
  const trimmed = text.trim().replace(",", ".");
  if (trimmed === "") return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

/** Number of decimals a step implies, so stepped values do not show floating-point noise. */
export function stepDecimals(step: number): number {
  const text = String(step);
  if (text.includes("e-")) return Number(text.split("e-")[1]);
  return text.includes(".") ? text.split(".")[1].length : 0;
}

/** Moves a value one step down or up and keeps it in the range. */
export function stepValue(
  value: number,
  direction: -1 | 1,
  { min, max, step = 1 }: { min: number; max: number; step?: number },
): number {
  const start = Number.isFinite(value) ? value : min;
  const next = Number((start + direction * step).toFixed(stepDecimals(step)));
  return clampToRange(next, min, max);
}
