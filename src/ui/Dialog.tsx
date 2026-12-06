import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { IconButton } from "./IconButton";

/**
 * A focused sub-task above the page. The browser keeps focus inside it,
 * closes it on Escape and returns focus to the control that opened it. Its
 * content stays in the page while closed, so a draft entered in it is kept.
 */
export function Dialog({
  open,
  onClose,
  title,
  closeLabel,
  wide = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  /** The accessible name of the close button. */
  closeLabel: string;
  wide?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // The browser focuses the close button first; a form asks for its first field instead.
      dialog.querySelector<HTMLElement>("[data-initial-focus]")?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    // Moving to another step by the browser's history would leave an open dialog inside a hidden step.
    const closeOnNavigation = () => {
      if (ref.current?.open) ref.current.close();
    };
    window.addEventListener("hashchange", closeOnNavigation);
    return () => window.removeEventListener("hashchange", closeOnNavigation);
  }, []);

  return (
    <dialog
      ref={ref}
      data-ui="dialog"
      data-wide={wide || undefined}
      aria-labelledby={titleId}
      onClose={onClose}
      className="ui-dialog on-sheet"
    >
      <div className="flex items-start justify-between gap-4">
        <h2 id={titleId} data-type-role="title" className="type-title min-w-0 break-words text-ink">{title}</h2>
        <IconButton icon={X} label={closeLabel} tooltipAlign="end" onClick={() => ref.current?.close()} />
      </div>
      <div className="mt-4 grid min-w-0 gap-5">{children}</div>
    </dialog>
  );
}
