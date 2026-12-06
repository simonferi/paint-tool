import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, FolderOpen, TriangleAlert } from "lucide-react";
import type { Project } from "../domain";
import {
  Button,
  Dialog,
  Field,
  Icon,
  StatusMessage,
  Subheading,
  TextInput,
  type StatusKind,
} from "../ui";

export type ProjectNotice = {
  kind: StatusKind;
  text: string;
};

function storageLabelKey(project: Project): "projects.folderAttached" | "projects.fallbackCard" {
  return project.storage.mode === "filesystem" ? "projects.folderAttached" : "projects.fallbackCard";
}

/**
 * The project button of the top bar and the dialog it opens: the projects of
 * this device, a new project by name, and where the open project is stored.
 * A message about the project is shown beside whichever of the two is on screen.
 */
export function ProjectSwitcher({
  projects,
  activeProject,
  notice,
  folderAccessAvailable,
  onSelect,
  onCreate,
  onAttachFolder,
}: {
  projects: Project[];
  activeProject: Project | null;
  notice: ProjectNotice | null;
  folderAccessAvailable: boolean;
  onSelect: (project: Project) => Promise<void>;
  /** Resolves to whether the project was created. */
  onCreate: (name: string) => Promise<boolean>;
  onAttachFolder: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      if (await onCreate(name)) {
        setName("");
        setOpen(false);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSelect(project: Project) {
    setBusy(true);
    try {
      await onSelect(project);
      setOpen(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {activeProject && (
        <button
          type="button"
          data-ui="project-button"
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
          className={
            "inline-flex min-h-control min-w-0 max-w-full cursor-pointer items-center gap-2 rounded-full border "
            + "border-line-control px-4 py-1 font-semibold transition-colors duration-150 hover:bg-sunken"
          }
        >
          <Icon icon={FolderOpen} />
          <span className="min-w-0 break-words text-left">
            <span className="sr-only">{t("projects.active")}: </span>
            {activeProject.name}
          </span>
          <Icon icon={ChevronDown} />
        </button>
      )}
      {!open && notice && (
        <p
          role={notice.kind === "failure" ? "alert" : "status"}
          data-ui="project-notice"
          className="type-meta flex min-w-0 flex-1 basis-[14rem] items-start gap-[6px] text-muted"
        >
          {(notice.kind === "failure" || notice.kind === "warning") && (
            <Icon icon={TriangleAlert} size={14} className="mt-px text-ink" />
          )}
          <span className="min-w-0 break-words">{notice.text}</span>
        </p>
      )}

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={t("projects.heading")}
        closeLabel={t("controls.close")}
      >
        <ul className="grid min-w-0 gap-1">
          {projects.map((project) => {
            const current = project.id === activeProject?.id;
            return (
              <li key={project.id} className="min-w-0">
                <button
                  type="button"
                  aria-current={current ? "true" : undefined}
                  disabled={busy}
                  onClick={() => void handleSelect(project)}
                  className={`w-full cursor-pointer rounded-[14px] border px-3 py-2 text-left transition-colors duration-150 ${
                    current ? "border-line-control bg-surface" : "border-transparent hover:bg-sunken"
                  }`}
                >
                  <span className={`block break-words ${current ? "font-bold" : "font-medium"}`}>{project.name}</span>
                  <span className="type-meta mt-0.5 block text-muted">{t(storageLabelKey(project))}</span>
                </button>
              </li>
            );
          })}
        </ul>

        <form className="grid min-w-0 gap-3 border-t border-line pt-4" onSubmit={(event) => void handleCreate(event)}>
          <Subheading level={3}>{t("projects.newHeading")}</Subheading>
          <div className="flex min-w-0 flex-wrap items-end gap-3">
            <Field label={t("projects.name")} className="min-w-[12rem] flex-1">
              <TextInput value={name} maxLength={120} onChange={(event) => setName(event.target.value)} />
            </Field>
            <Button type="submit" variant="primary" disabled={busy}>{t("projects.create")}</Button>
          </div>
        </form>

        {activeProject && (
          <div className="grid min-w-0 justify-items-start gap-3 border-t border-line pt-4">
            <Subheading level={3}>{t("projects.storageOf", { name: activeProject.name })}</Subheading>
            <p data-ui="storage-state" className="text-muted">
              {t("projects.storage")}: <strong className="font-semibold text-ink">
                {activeProject.storage.mode === "filesystem" ? t("projects.folder") : t("projects.fallback")}
              </strong>
            </p>
            <Button icon={FolderOpen} onClick={() => void onAttachFolder()} disabled={!folderAccessAvailable}>
              {t("projects.attach")}
            </Button>
            {!folderAccessAvailable && <p className="type-meta text-muted">{t("projects.folderUnavailable")}</p>}
          </div>
        )}
        {open && notice && <StatusMessage kind={notice.kind}>{notice.text}</StatusMessage>}
      </Dialog>
    </>
  );
}
