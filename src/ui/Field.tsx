import { createContext, useContext, useId, type ReactNode } from "react";
import { CircleAlert } from "lucide-react";
import { cx } from "./cx";
import { Icon } from "./Icon";

type FieldControl = {
  id: string;
  describedBy?: string;
  invalid: boolean;
};

const FieldContext = createContext<FieldControl | null>(null);

/** Attributes that tie a control to the label, hint and error of the Field around it. */
export function useFieldControl(own: {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean | "true" | "false" | "grammar" | "spelling";
}): { id?: string; "aria-describedby"?: string; "aria-invalid"?: true } {
  const field = useContext(FieldContext);
  const invalid = own["aria-invalid"] === true || own["aria-invalid"] === "true" || field?.invalid === true;
  return {
    id: own.id ?? field?.id,
    "aria-describedby": own["aria-describedby"] ?? field?.describedBy,
    "aria-invalid": invalid || undefined,
  };
}

export function FieldLabel({
  htmlFor,
  id,
  children,
}: {
  htmlFor?: string;
  id?: string;
  children: ReactNode;
}) {
  return htmlFor
    ? <label htmlFor={htmlFor} id={id} className="type-label text-ink">{children}</label>
    : <span id={id} className="type-label text-ink">{children}</span>;
}

export function FieldMessage({
  id,
  error = false,
  children,
}: {
  id?: string;
  error?: boolean;
  children: ReactNode;
}) {
  return error ? (
    <p id={id} className="type-meta flex items-start gap-[5px] font-medium text-danger">
      <Icon icon={CircleAlert} size={14} className="mt-px" />
      <span>{children}</span>
    </p>
  ) : (
    <p id={id} className="type-meta text-muted">{children}</p>
  );
}

/** A labelled control with an optional hint; an error replaces the hint and marks the control invalid. */
export function Field({
  label,
  hint,
  error,
  className,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  /** Layout only: where the field sits in its grid. */
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  const messageId = `${id}-message`;
  const message = error || hint;
  return (
    <div data-ui="field" className={cx("grid min-w-0 content-start gap-[5px]", className)}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <FieldContext.Provider
        value={{ id, describedBy: message ? messageId : undefined, invalid: Boolean(error) }}
      >
        {children}
      </FieldContext.Provider>
      {message && <FieldMessage id={messageId} error={Boolean(error)}>{message}</FieldMessage>}
    </div>
  );
}
