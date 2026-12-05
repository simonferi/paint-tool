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
          "rounded-surface border border-line-strong bg-sunken px-4 py-6 text-center text-muted transition-colors duration-150",
          dragging ? "border-solid bg-raised" : "border-dashed",
        )}
      >
        <label className={cx("grid justify-items-center gap-2", disabled ? "cursor-not-allowed" : "cursor-pointer")}>
          <Icon icon={ImageUp} size={24} className="text-ink" />
          <span className="type-subheading text-ink">{title}</span>
          <span className="type-meta max-w-[42ch]">{formats}</span>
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
              "mt-1 inline-flex min-h-control items-center justify-center rounded-full border border-line-control bg-raised px-4 py-1",
              "font-semibold transition-colors duration-150",
              "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus",
              disabled ? "text-subtle" : "text-ink hover:border-line-strong",
            )}
          >
            {actionLabel}
          </span>
        </label>
      </div>
      {rejected && <StatusMessage kind="warning">{rejectedMessage}</StatusMessage>}
    </div>
  );
}
