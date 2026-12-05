import type { ReactNode } from "react";
import { Check, CircleX, TriangleAlert } from "lucide-react";
import { cx } from "./cx";
import { Icon } from "./Icon";

export type StatusKind = "neutral" | "success" | "warning" | "failure";

const kinds: Record<StatusKind, string> = {
  neutral: "bg-raised text-muted",
  success: "bg-raised font-medium text-success",
  warning: "bg-warning-soft text-ink",
  failure: "bg-danger-soft text-ink",
};

/**
 * A small notice next to what caused it. A failure is announced at once,
 * other kinds without interrupting. Without content the live region stays in
 * the page, empty and invisible, so a later message is announced.
 */
export function StatusMessage({
  kind = "neutral",
  children,
}: {
  kind?: StatusKind;
  children?: ReactNode;
}) {
  const role = kind === "failure" ? "alert" : "status";
  if (children === null || children === undefined || children === false || children === "") {
    return <p role={role} className="sr-only" />;
  }
  return (
    <p
      role={role}
      data-ui="status"
      data-kind={kind}
      className={cx(
        "flex w-fit min-w-0 max-w-full items-start gap-2 rounded-field border border-line px-[13px] py-[9px] shadow-message",
        kinds[kind],
      )}
    >
      {kind === "success" && <Icon icon={Check} className="mt-[3px]" />}
      {kind === "warning" && <Icon icon={TriangleAlert} className="mt-[3px] text-warning" />}
      {kind === "failure" && <Icon icon={CircleX} className="mt-[3px] text-danger" />}
      <span className="min-w-0 break-words">{children}</span>
    </p>
  );
}
