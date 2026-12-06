import { useEffect, useMemo, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import type { AssetRole, Project, ProjectAsset } from "../../domain";
import i18nInstance from "../../i18n";
import { assetStorage } from "../../storage";
import { DropZone, Heading, Mount, StatusMessage, Surface, Tag, type StatusKind } from "../../ui";
import { StepPanel } from "../workspace/StepPanel";

const imageAccept = "image/*,.jpg,.jpeg,.png,.webp";
const roles = ["reference", "artwork"] as const;

/** A notice about one of the two images, shown in its slot. */
export type ImageNotice = {
  role: AssetRole;
  kind: StatusKind;
  text: string;
};

function formatAspectRatio(width: number, height: number, locale: string): string {
  let first = width;
  let second = height;
  while (second !== 0) {
    [first, second] = [second, first % second];
  }
  const divisor = Math.max(1, first);
  return `${width / divisor}:${height / divisor} (${(width / height).toLocaleString(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })})`;
}

function ImageSlot({
  project,
  role,
  asset,
  pendingFile,
  busy,
  locked,
  primary,
  notice,
  inputRef,
  onFile,
}: {
  project: Project;
  role: AssetRole;
  asset?: ProjectAsset;
  pendingFile?: File;
  busy: boolean;
  locked: boolean;
  primary: boolean;
  notice: ImageNotice | null;
  inputRef: RefObject<HTMLInputElement | null>;
  onFile: (file: File) => void;
}) {
  const { t, i18n } = useTranslation();
  const storageProject = useMemo(
    () => ({ id: project.id, storage: project.storage }),
    [project.id, project.storage],
  );
  const [src, setSrc] = useState<string | null>(null);
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setSrc(null);
    setDimensions(null);
    setError("");

    const showBlob = (blob: Blob | undefined) => {
      if (!active) return;
      if (!blob) {
        setError(i18nInstance.t("images.savedUnavailable"));
        return;
      }
      objectUrl = URL.createObjectURL(blob);
      setSrc(objectUrl);
    };

    if (pendingFile) {
      showBlob(pendingFile);
    } else if (asset) {
      assetStorage.readAsset(storageProject, asset)
        .then(showBlob)
        .catch((readError: unknown) => {
          if (active) {
            setError(readError instanceof Error ? readError.message : i18nInstance.t("images.loadError"));
          }
        });
    }

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [asset, pendingFile, storageProject]);

  const roleName = t(role === "reference" ? "roles.reference" : "roles.artwork");
  const headingId = `image-slot-${role}`;
  const holdsImage = Boolean(asset) && !error;
  const uploadTitle = holdsImage
    ? t(role === "reference" ? "roles.referenceReplace" : "roles.artworkReplace")
    : t(role === "reference" ? "roles.referenceUpload" : "roles.artworkUpload");

  return (
    <section
      aria-labelledby={headingId}
      data-ui="image-slot"
      data-role={role}
      className="grid min-w-0 content-start gap-3"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Heading id={headingId}>{roleName}</Heading>
        <Tag>{t(role === "reference" ? "images.required" : "images.optional")}</Tag>
      </div>
      <DropZone
        title={uploadTitle}
        formats={`${t("images.dropHint")} ${t("images.acceptedTypes")}`}
        actionLabel={busy ? t("progress.processing") : t(holdsImage ? "images.replace" : "images.choose")}
        rejectedMessage={`${t("images.unsupportedFile")} ${t("images.acceptedTypes")}`}
        accept={imageAccept}
        disabled={locked}
        compact={holdsImage}
        primary={primary}
        inputRef={inputRef}
        onFile={onFile}
      />
      {(src || error || asset) && (
        <Mount className="grid min-h-32 place-items-center p-3">
          {src ? (
            <img
              src={src}
              alt={t("images.previewAlt", { role: roleName })}
              onLoad={(event) => setDimensions({
                width: event.currentTarget.naturalWidth,
                height: event.currentTarget.naturalHeight,
              })}
              onError={() => setError(t("images.openError"))}
              className="block h-auto max-h-[clamp(10rem,34dvh,20rem)] w-auto max-w-full object-contain"
            />
          ) : (
            <p role={error ? "status" : undefined} className="type-meta px-4 text-center text-muted">
              {error || t("images.previewPlaceholder")}
            </p>
          )}
        </Mount>
      )}
      {asset && !pendingFile && (
        <div data-ui="file-details" className="grid min-w-0 gap-px">
          <p className="break-words font-semibold text-ink">{asset.fileName}</p>
          {dimensions && (
            <p className="type-meta tabular-nums text-muted">
              {dimensions.width} × {dimensions.height} px · {t("images.aspectRatio", {
                ratio: formatAspectRatio(dimensions.width, dimensions.height, i18n.language),
              })}
            </p>
          )}
          <p className="type-meta break-words text-muted">
            {t("images.storedIn", {
              location: asset.storageMode === "filesystem" ? t("images.storageFile") : t("images.storageFallback"),
            })}
            {" · "}{asset.relativePath}
          </p>
        </div>
      )}
      {notice && <StatusMessage kind={notice.kind}>{notice.text}</StatusMessage>}
    </section>
  );
}

/** The first step: the reference image and, optionally, the work in progress. */
export function ImagesStep({
  project,
  assets,
  pendingFiles,
  busyRole,
  inputRefs,
  status,
  notice,
  onFile,
}: {
  project: Project;
  assets: ProjectAsset[];
  pendingFiles: Partial<Record<AssetRole, File>>;
  busyRole: AssetRole | null;
  inputRefs: Record<AssetRole, RefObject<HTMLInputElement | null>>;
  /** What the step's status region says: progress, the outcome of the last upload, or a failure. */
  status: { kind: StatusKind; text: string };
  notice: ImageNotice | null;
  onFile: (role: AssetRole, file: File) => void;
}) {
  const { t } = useTranslation();
  const hasReference = assets.some((asset) => asset.role === "reference");

  return (
    <StepPanel
      step="images"
      lead={t("images.description")}
      status={<StatusMessage kind={status.kind}>{status.text}</StatusMessage>}
    >
      <Surface>
        <div className="grid gap-x-8 gap-y-6 md:grid-cols-2">
          {roles.map((role) => (
            <ImageSlot
              key={role}
              project={project}
              role={role}
              asset={assets.find((asset) => asset.role === role)}
              pendingFile={pendingFiles[role]}
              busy={busyRole === role}
              locked={busyRole !== null}
              primary={role === "reference" && !hasReference}
              notice={notice?.role === role ? notice : null}
              inputRef={inputRefs[role]}
              onFile={(file) => onFile(role, file)}
            />
          ))}
        </div>
      </Surface>
    </StepPanel>
  );
}
