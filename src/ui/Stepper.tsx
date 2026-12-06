import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Minus, Plus } from "lucide-react";
import { FieldLabel } from "./Field";
import { IconButton } from "./IconButton";
import { clampToRange, parseNumericInput, stepValue } from "./numeric";

/** A whole-number count with decrease and increase buttons around an editable value. */
export function Stepper({
  label,
  value,
  min,
  max,
  onChange,
  disabled = false,
  allowOutOfRange = false,
  invalid = false,
  describedBy,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  /** Passes a typed value on as it is, so the form can explain why it is not accepted. */
  allowOutOfRange?: boolean;
  invalid?: boolean;
  /** The id of the message that explains an invalid value. */
  describedBy?: string;
}) {
  const { t } = useTranslation();
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const committed = allowOutOfRange ? value : clampToRange(Math.round(value), min, max);

  function handleTyped(text: string) {
    setDraft(text);
    const typed = parseNumericInput(text);
    if (typed === null) return;
    onChange(allowOutOfRange ? typed : clampToRange(Math.round(typed), min, max));
  }

  function handleStep(direction: -1 | 1) {
    setDraft(null);
    onChange(stepValue(Math.round(committed), direction, { min, max }));
  }

  return (
    <div className="grid min-w-0 content-start justify-items-start gap-[5px]">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div
        data-ui="stepper"
        data-focus-ring=""
        className={
          "inline-flex h-control items-stretch rounded-field border bg-control p-px "
          + (invalid ? "border-danger" : "border-line-control")
        }
      >
        <IconButton
          icon={Minus}
          inset
          label={t("controls.decrease", { label })}
          tooltipAlign="start"
          disabled={disabled || committed <= min}
          onClick={() => handleStep(-1)}
        />
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={1}
          value={draft ?? String(committed)}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onChange={(event) => handleTyped(event.target.value)}
          onBlur={() => setDraft(null)}
          className={
            "ui-plain-number w-[52px] border-x border-line bg-transparent text-center font-semibold tabular-nums "
            + "text-ink disabled:text-subtle"
          }
        />
        <IconButton
          icon={Plus}
          inset
          label={t("controls.increase", { label })}
          tooltipAlign="end"
          disabled={disabled || committed >= max}
          onClick={() => handleStep(1)}
        />
      </div>
    </div>
  );
}
