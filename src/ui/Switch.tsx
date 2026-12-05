import type { InputHTMLAttributes } from "react";

/** An on/off setting that takes effect immediately. */
export function Switch({
  label,
  checked,
  onChange,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "type" | "role" | "onChange" | "checked"> & {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label data-ui="switch" className="inline-flex min-h-control min-w-[44px] cursor-pointer items-center gap-[9px] font-medium">
      <input
        {...rest}
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="ui-switch"
      />
      <span>{label}</span>
    </label>
  );
}
