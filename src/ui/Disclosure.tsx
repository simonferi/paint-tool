import { useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Icon } from "./Icon";

/**
 * Optional detail behind a labelled row. The content stays in the page while
 * closed, so the values entered in it are kept.
 */
export function Disclosure({
  label,
  hint,
  open,
  defaultOpen = false,
  onOpenChange,
  children,
}: {
  label: string;
  /** One line beside the label saying what the content is for. */
  hint?: ReactNode;
  /** Sets the state from outside, for content that has to open by itself. */
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}) {
  const [ownOpen, setOwnOpen] = useState(defaultOpen);
  const isOpen = open ?? ownOpen;
  return (
    <details
      data-ui="disclosure"
      open={isOpen}
      onToggle={(event) => {
        const next = event.currentTarget.open;
        if (next === isOpen) return;
        setOwnOpen(next);
        onOpenChange?.(next);
      }}
      className="group min-w-0 border-y border-line"
    >
      <summary
        className={
          "flex min-h-control cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-px rounded-field py-2 "
          + "transition-colors duration-150 hover:bg-sunken [&::-webkit-details-marker]:hidden"
        }
      >
        <Icon icon={ChevronRight} className="transition-transform duration-150 group-open:rotate-90" />
        <span className="font-semibold text-ink">{label}</span>
        {hint && <span className="type-meta text-muted">{hint}</span>}
      </summary>
      <div className="grid min-w-0 gap-4 pb-4 pt-2">{children}</div>
    </details>
  );
}
