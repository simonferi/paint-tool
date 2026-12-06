import { useState, type DragEvent, type Ref } from "react";
import { ImageUp } from "lucide-react";
import { acceptsFile } from "./accept";
import { cx } from "./cx";
import { Icon } from "./Icon";
import { StatusMessage } from "./StatusMessage";

/** Takes one file, dropped onto the zone or picked in the file chooser. */
export function DropZone({
  title,
  formats,
  actionLabel,
  rejectedMessage,
  accept,
  disabled = false,
  compact = false,
  primary = false,
  inputRef,
  onFile,
}: {
  title: string;
  /** The accepted formats, in words. */
  formats: string;
  actionLabel: string;
  /** Shown in place when a file of another kind is dropped or chosen. */
  rejectedMessage: string;
  accept: string;
  disabled?: boolean;
  /** A single row, for a slot that already holds a file. */
  compact?: boolean;
  /** Draws the action as the main action of the view. */
  primary?: boolean;
  inputRef?: Ref<HTMLInputElement>;
  onFile: (file: File) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const [rejected, setRejected] = useState(false);

  function take(file: File | undefined) {
    if (!file || disabled) return;
    if (!acceptsFile(file, accept)) {
      setRejected(true);
      return;
    }
    setRejected(false);
    onFile(file);
  }

  function handleDrag(event: DragEvent<HTMLDivElement>, over: boolean) {
    event.preventDefault();
    if (!disabled) setDragging(over);
  }

  return (
    <div className="grid min-w-0 gap-2">
      <div
        data-ui="dropzone"
        data-dragging={dragging || undefined}
        onDragEnter={(event) => handleDrag(event, true)}
        onDragOver={(event) => handleDrag(event, true)}
        onDragLeave={(event) => handleDrag(event, false)}
        onDrop={(event) => {
          handleDrag(event, false);
          take(event.dataTransfer.files[0]);
        }}
        className={cx(
          "rounded-surface border border-line-strong bg-sunken px-4 text-muted transition-colors duration-150",
          compact ? "py-3" : "py-6 text-center",
          dragging ? "border-solid bg-raised" : "border-dashed",
        )}
      >
        <label
          className={cx(
            compact ? "flex flex-wrap items-center gap-x-4 gap-y-2" : "grid justify-items-center gap-2",
            disabled ? "cursor-not-allowed" : "cursor-pointer",
          )}
        >
          {!compact && <Icon icon={ImageUp} size={24} className="text-ink" />}
          <span className={cx("grid min-w-0 gap-px", compact ? "flex-1" : "justify-items-center")}>
            <span className="type-subheading text-ink">{title}</span>
            <span className="type-meta max-w-[42ch]">{formats}</span>
          </span>
          <input
            ref={inputRef}
            type="file"
            accept={accept}
            disabled={disabled}
            onChange={(event) => {
              take(event.target.files?.[0]);
              event.target.value = "";
            }}
            className="peer sr-only"
          />
          <span
            className={cx(
              "inline-flex min-h-control items-center justify-center rounded-full border px-4 py-1",
              "font-semibold transition-colors duration-150",
              "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus",
              !compact && "mt-1",
              disabled
                ? "border-line-control bg-raised text-subtle"
                : primary
                  ? "border-accent bg-accent text-on-accent hover:border-accent-hover hover:bg-accent-hover"
                  : "border-line-control bg-raised text-ink hover:border-line-strong",
            )}
            data-variant={primary ? "primary" : "secondary"}
          >
            {actionLabel}
          </span>
        </label>
      </div>
      {rejected && <StatusMessage kind="warning">{rejectedMessage}</StatusMessage>}
    </div>
  );
}
