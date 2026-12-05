import { useId, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { RotateCcw } from "lucide-react";
import { FieldLabel } from "./Field";
import { IconButton } from "./IconButton";
import { clampToRange, fillFraction, parseNumericInput, stepDecimals } from "./numeric";

/** A value on a continuous range: a slider, the same value as an editable number, and a reset. */
export function Slider({
  label,
  value,
  min,
  max,
  step,
  defaultValue,
  onChange,
  disabled = false,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const decimals = stepDecimals(step);
  const committed = clampToRange(value, min, max);

  function handleTyped(text: string) {
    setDraft(text);
    const typed = parseNumericInput(text);
    if (typed !== null) onChange(clampToRange(typed, min, max));
  }

  return (
    <div data-ui="slider" className="grid min-w-0 content-start gap-[5px]">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className="grid grid-cols-[minmax(0,1fr)_72px_auto] items-center gap-[10px]">
        <span className="ui-slider" style={{ "--v": fillFraction(committed, min, max) } as CSSProperties}>
          <input
            id={id}
            type="range"
            min={min}
            max={max}
            step={step}
            value={committed}
            disabled={disabled}
            onChange={(event) => onChange(clampToRange(Number(event.target.value), min, max))}
          />
        </span>
        <input
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          aria-label={t("controls.sliderValue", { label })}
          value={draft ?? committed.toFixed(decimals)}
          disabled={disabled}
          onChange={(event) => handleTyped(event.target.value)}
          onBlur={() => setDraft(null)}
          data-ui="input"
          className={
            "ui-plain-number h-control w-full min-w-0 rounded-field border border-line-control bg-control px-2 "
            + "text-center tabular-nums text-ink transition-colors duration-150 hover:border-line-strong "
            + "disabled:cursor-not-allowed disabled:border-line disabled:text-subtle"
          }
        />
        <IconButton
          icon={RotateCcw}
          label={t("controls.sliderReset", { label })}
          tooltipAlign="end"
          disabled={disabled || committed === defaultValue}
          onClick={() => {
            setDraft(null);
            onChange(clampToRange(defaultValue, min, max));
          }}
        />
      </div>
    </div>
  );
}
