import type { InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cx } from "./cx";
import { useFieldControl } from "./Field";

const box = "w-full min-w-0 rounded-field border border-line-control bg-control text-ink "
  + "transition-colors duration-150 placeholder:text-muted hover:border-line-strong "
  + "aria-invalid:border-danger disabled:cursor-not-allowed disabled:border-line disabled:text-subtle";

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "type">;

export function TextInput(props: InputProps) {
  const control = useFieldControl(props);
  return <input {...props} {...control} type="text" data-ui="input" className={cx(box, "h-control px-3")} />;
}

/** A number field; a unit is shown at its trailing edge. */
export function NumberInput({ unit, ...props }: InputProps & { unit?: string }) {
  const control = useFieldControl(props);
  if (!unit) {
    return <input {...props} {...control} type="number" data-ui="input" className={cx(box, "h-control px-3")} />;
  }
  return (
    <span
      data-ui="input"
      data-focus-ring=""
      className={cx(
        box,
        "flex h-control items-center has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2",
        "has-[:focus-visible]:outline-focus has-[[aria-invalid]]:border-danger",
      )}
    >
      <input
        {...props}
        {...control}
        type="number"
        className="h-full min-w-0 flex-1 bg-transparent pl-3 pr-1 outline-none placeholder:text-muted"
      />
      <span aria-hidden="true" className="type-meta shrink-0 pr-3 text-muted">{unit}</span>
    </span>
  );
}

export function TextArea({
  monospace = false,
  ...props
}: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "className"> & { monospace?: boolean }) {
  const control = useFieldControl(props);
  return (
    <textarea
      {...props}
      {...control}
      data-ui="input"
      className={cx(box, "block resize-y px-3 py-2", monospace && "font-mono")}
    />
  );
}

/** A colour as a round swatch that opens the platform colour picker, with its HEX value beside it. */
export function ColorWell({ value, ...props }: Omit<InputProps, "value"> & { value: string }) {
  const control = useFieldControl(props);
  return (
    <span data-ui="input" className={cx(box, "flex h-control items-center gap-[10px] px-2")}>
      <input {...props} {...control} type="color" value={value} className="ui-color-well" />
      <span className="tabular-nums">{value.toUpperCase()}</span>
    </span>
  );
}

/** A native select; its closed field and its option list both use the theme. */
export function Select(props: Omit<SelectHTMLAttributes<HTMLSelectElement>, "className">) {
  const control = useFieldControl(props);
  return <select {...props} {...control} data-ui="select" className="ui-select" />;
}

/** A confirmation that is saved with its form. */
export function Checkbox({
  label,
  ...props
}: Omit<InputProps, "children"> & { label: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-2">
      <input {...props} type="checkbox" className="mt-[3px] size-4 shrink-0 cursor-pointer" />
      <span>{label}</span>
    </label>
  );
}
