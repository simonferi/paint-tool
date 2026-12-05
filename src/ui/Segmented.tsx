import { useId } from "react";
import { cx } from "./cx";
import { FieldLabel } from "./Field";
import { Icon, type IconGlyph } from "./Icon";

export type SegmentedOption<Value extends string> = {
  value: Value;
  label: string;
  icon?: IconGlyph;
  disabled?: boolean;
};

/** One of two to four short options, all visible; the choice applies immediately. */
export function Segmented<Value extends string>({
  label,
  labelHidden = false,
  value,
  options,
  onChange,
  disabled = false,
  className,
}: {
  label: string;
  /** Keeps the label for assistive technology only, where the surroundings already say what is chosen. */
  labelHidden?: boolean;
  value: Value;
  options: ReadonlyArray<SegmentedOption<Value>>;
  onChange: (value: Value) => void;
  disabled?: boolean;
  /** Layout only. */
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cx("grid min-w-0 content-start justify-items-start gap-[5px]", className)}>
      <span className={labelHidden ? "sr-only" : "contents"}>
        <FieldLabel id={`${id}-label`}>{label}</FieldLabel>
      </span>
      <div role="radiogroup" aria-labelledby={`${id}-label`} data-ui="segmented" className="ui-segmented">
        {options.map((option) => (
          <label key={option.value}>
            <input
              type="radio"
              name={id}
              value={option.value}
              checked={option.value === value}
              disabled={disabled || option.disabled}
              onChange={() => onChange(option.value)}
            />
            <span>
              {option.icon && <Icon icon={option.icon} />}
              {option.label}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
