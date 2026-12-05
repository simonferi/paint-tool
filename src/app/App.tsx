import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { FolderOpen, Lock, Monitor, Moon, Plus, Sun } from "lucide-react";
import { useAppStore } from "./store";
import { useThemePreference, type ThemePreference } from "./theme";
import {
  attachDirectory,
  createAndSaveProject,
  getCachedAnalysis,
  importAndAnalyzeAsset,
} from "../application/project-service";
import { ImageProcessingClient } from "../image-processing/client";
import {
  compositionPlanSchema,
  defaultCompositionPlan,
  defaultProjectWorkspace,
  type AssetRole,
  type CompositionPlan,
  type GridMode,
  type Project,
  type ProjectAsset,
  type ProjectWorkspace,
} from "../domain";
import { assetStorage, projectRepository } from "../storage";
import type { AssetFallbackReason } from "../storage/asset-storage";
import { directoryPickerAvailable } from "../storage/filesystem-types";
import { CompositionPreview } from "../features/composition/CompositionPreview";
import { PaletteWorkspace } from "../features/palette/PaletteWorkspace";
import { ToneLab } from "../features/tone-lab/ToneLab";
import {
  compositionSummary,
  validateCompositionPlan,
  type GeometryMessageKey,
} from "../features/composition/geometry";
import type { AnalysisProgress } from "../image-processing/client";
import i18nInstance, { supportedLanguages, type SupportedLanguage } from "../i18n";
import {
  Button,
  DropZone,
  Field,
  Heading,
  Icon,
  IconButton,
  Mount,
  NumberInput,
  SectionHeader,
  Segmented,
  Select,
  Slider,
  StatusMessage,
  Stepper,
  Surface,
  Tag,
  TextInput,
  ViewHeader,
  type SegmentedOption,
  type StatusKind,
} from "../ui";

const imageAccept = "image/*,.jpg,.jpeg,.png,.webp";

const appearanceOptions = [
  { value: "light", labelKey: "app.appearanceLight", icon: Sun },
  { value: "dark", labelKey: "app.appearanceDark", icon: Moon },
  { value: "system", labelKey: "app.appearanceSystem", icon: Monitor },
] as const;

const frameDefaults = { scale: 1, offsetX: 0, offsetY: 0 };

const languageNameKeys = {
  en: "app.languageEnglish",
  sk: "app.languageSlovak",
  cs: "app.languageCzech",
  hu: "app.languageHungarian",
} as const satisfies Record<SupportedLanguage, string>;

const progressKeys = {
  decode: "progress.decode",
  sample: "progress.sample",
  analyze: "progress.analyze",
  quantize: "progress.quantize",
  map: "progress.map",
  transform: "progress.transform",
} as const satisfies Record<AnalysisProgress["stage"], string>;

function roleKey(role: AssetRole): "roles.reference" | "roles.artwork" {
  return role === "reference" ? "roles.reference" : "roles.artwork";
}

function roleUploadKey(role: AssetRole): "roles.referenceUpload" | "roles.artworkUpload" {
  return role === "reference" ? "roles.referenceUpload" : "roles.artworkUpload";
}

function formatMean(mean: number) {
  return `${Math.round((mean / 255) * 100)} / 100`;
}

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

function ProjectImagePreview({
  project,
  role,
  asset,
  pendingFile,
}: {
  project: Project;
  role: AssetRole;
  asset?: ProjectAsset;
  pendingFile?: File;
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

  return (
    <div className="grid min-w-0 gap-2">
      <Mount className="grid min-h-44 place-items-center p-3">
        {src ? (
          <img
            src={src}
            alt={t("images.previewAlt", { role: t(roleKey(role)) })}
            onLoad={(event) => setDimensions({
              width: event.currentTarget.naturalWidth,
              height: event.currentTarget.naturalHeight,
            })}
            onError={() => setError(t("images.openError"))}
            className="block h-auto max-h-64 w-auto max-w-full object-contain"
          />
        ) : (
          <p className="type-meta px-4 text-center text-muted">
            {error || t("images.previewPlaceholder")}
          </p>
        )}
      </Mount>
      {(dimensions || error) && (
        <p role={error ? "status" : undefined} className="type-meta tabular-nums text-muted">
          {error || (dimensions && (
            <>
              {dimensions.width} × {dimensions.height} px · {t("images.aspectRatio", {
                ratio: formatAspectRatio(dimensions.width, dimensions.height, i18n.language),
              })}
            </>
          ))}
        </p>
      )}
    </div>
  );
}

function ProjectCard({
  project,
  active,
  onSelect,
}: {
  project: Project;
  active: boolean;
  onSelect: () => void;
}) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={active ? "true" : undefined}
      className={`w-full cursor-pointer rounded-[14px] border px-3 py-2 text-left transition-colors duration-150 ${
        active
          ? "on-sheet border-line-control bg-raised"
          : "border-transparent hover:bg-sunken"
      }`}
    >
      <span className={`block break-words ${active ? "font-bold" : "font-medium"}`}>{project.name}</span>
      <span className="type-meta mt-0.5 block text-muted">
        {project.storage.mode === "filesystem" ? t("projects.folderAttached") : t("projects.fallbackCard")}
      </span>
    </button>
  );
}

function AssetCard({
  asset,
  analysis,
}: {
  asset: ProjectAsset;
  analysis?: ReturnType<typeof useAppStore.getState>["analyses"][string];
}) {
  const { t } = useTranslation();
  return (
    <article className="grid min-w-0 gap-3 py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <Heading level={3}>{asset.fileName}</Heading>
          <p className="type-meta mt-1 tabular-nums text-muted">
            {t(roleKey(asset.role))}{" · "}
            {asset.width && asset.height ? `${asset.width} × ${asset.height} px · ` : ""}
            {asset.storageMode === "filesystem" ? t("images.storageFile") : t("images.storageFallback")}
          </p>
        </div>
        <Tag>{asset.relativePath}</Tag>
      </div>
      {analysis ? (
        <div className="grid gap-x-6 gap-y-1 tabular-nums text-muted sm:grid-cols-2">
          <span>{t("analysis.meanTone")}: <strong className="font-semibold text-ink">{formatMean(analysis.tone.mean)}</strong></span>
          <span>{t("analysis.analyzedPixels")}: <strong className="font-semibold text-ink">{analysis.tone.sampleCount}</strong></span>
          <span className="sm:col-span-2">{t("analysis.toneDistribution")}: <strong className="font-semibold text-ink">{analysis.tone.bins.join(" · ")}</strong></span>
        </div>
      ) : (
        <p className="text-muted">{t("analysis.unavailable")}</p>
      )}
    </article>
  );
}

type CompositionFeedback =
  | { kind: "autoSaved" | "saved" | "validation" }
  | { kind: "geometry"; key: GeometryMessageKey }
  | { kind: "error"; details?: string };

type AppMessageKey =
  | "projects.created"
  | "projects.folderNotAvailable"
  | "projects.folderConnected"
  | "images.consentDeclined"
  | "analysis.localFallbackNotice"
  | "analysis.imageSaved";

type AppMessage = {
  key: AppMessageKey;
  role?: AssetRole;
};

const appMessageKinds: Record<AppMessageKey, StatusKind> = {
  "projects.created": "success",
  "projects.folderNotAvailable": "warning",
  "projects.folderConnected": "success",
  "images.consentDeclined": "warning",
  "analysis.localFallbackNotice": "warning",
  "analysis.imageSaved": "success",
};

export function App() {
  const { t, i18n } = useTranslation();
  const { preference: themePreference, setPreference: setThemePreference } = useThemePreference();
  const [projectName, setProjectName] = useState("");
  const [appMessage, setAppMessage] = useState<AppMessage | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [busyRole, setBusyRole] = useState<AssetRole | null>(null);
  const [pendingFiles, setPendingFiles] = useState<Partial<Record<AssetRole, File>>>({});
  const [compositionDraft, setCompositionDraft] = useState<CompositionPlan>(defaultCompositionPlan);
  const [workspaceDraft, setWorkspaceDraft] = useState<ProjectWorkspace>(defaultProjectWorkspace);
  const [metadataProjectId, setMetadataProjectId] = useState<Project["id"] | null>(null);
  const [compositionFeedback, setCompositionFeedback] = useState<CompositionFeedback | null>(null);
  const inputRefs = {
    reference: useRef<HTMLInputElement>(null),
    artwork: useRef<HTMLInputElement>(null),
  };
  const clientRef = useRef<ImageProcessingClient | null>(null);
  const {
    projects,
    activeProject,
    assets,
    analyses,
    progressLabel,
    error,
    setProjects,
    setActiveProject,
    setAssets,
    setAnalysis,
    setAnalysisStatus,
    setError,
    analysisStatus,
  } = useAppStore();
  const activeProjectId = activeProject?.id;
  const updatePalettePreferences = useCallback((
    update: Partial<ProjectWorkspace["palette"]>,
  ) => {
    setCompositionFeedback(null);
    setWorkspaceDraft((current) => ({
      ...current,
      palette: { ...current.palette, ...update },
    }));
  }, []);
  const updatePaintPreferences = useCallback((
    update: Partial<ProjectWorkspace["paint"]>,
  ) => {
    setCompositionFeedback(null);
    setWorkspaceDraft((current) => ({
      ...current,
      paint: { ...current.paint, ...update },
    }));
  }, []);
  const updateCropFrame = useCallback((crop: CompositionPlan["crop"]) => {
    setCompositionFeedback(null);
    setCompositionDraft((current) => ({ ...current, crop }));
  }, []);

  useEffect(() => {
    const project = useAppStore.getState().activeProject;
    if (project && project.id === activeProjectId) {
      setCompositionDraft(structuredClone(project.composition ?? defaultCompositionPlan));
      setWorkspaceDraft(structuredClone(project.workspace ?? defaultProjectWorkspace));
      setMetadataProjectId(project.id);
      setCompositionFeedback(null);
    }
  }, [activeProjectId]);

  const persistProjectMetadata = useCallback(async (
    project: Project,
    composition: CompositionPlan,
    workspace: ProjectWorkspace,
  ): Promise<Project> => {
    const updatedProject: Project = {
      ...project,
      composition,
      workspace,
      updatedAt: new Date().toISOString(),
    };
    await projectRepository.saveProject(updatedProject);
    const state = useAppStore.getState();
    setProjects(state.projects.map((item) => item.id === project.id ? updatedProject : item));
    if (state.activeProject?.id === project.id) {
      setActiveProject(updatedProject);
    }
    return updatedProject;
  }, [setActiveProject, setProjects]);

  useEffect(() => {
    if (!activeProjectId || activeProjectId !== metadataProjectId || initializing) return;
    const projectId = activeProjectId;
    const timer = window.setTimeout(() => {
      const project = useAppStore.getState().activeProject;
      if (!project || project.id !== projectId) return;
      persistProjectMetadata(project, compositionDraft, workspaceDraft)
        .then(() => setCompositionFeedback({ kind: "autoSaved" }))
        .catch((saveError: unknown) => {
          setCompositionFeedback({
            kind: "error",
            details: saveError instanceof Error ? saveError.message : undefined,
          });
        });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [
    activeProjectId,
    compositionDraft,
    workspaceDraft,
    metadataProjectId,
    initializing,
    persistProjectMetadata,
  ]);

  useEffect(() => {
    let active = true;
    const client = new ImageProcessingClient();
    clientRef.current = client;
    projectRepository.listProjects()
      .then(async (storedProjects) => {
        if (!active) return;
        setProjects(storedProjects);
        const first = storedProjects[0] ?? null;
        setActiveProject(first);
        if (first) {
          const storedAssets = await projectRepository.listAssets(first.id);
          setAssets(storedAssets);
          for (const asset of storedAssets) {
            const cached = await getCachedAnalysis(asset);
            if (cached) setAnalysis(cached);
          }
        }
      })
      .catch((loadError: unknown) => {
        setError(loadError instanceof Error ? loadError.message : i18nInstance.t("projects.loadError"));
      })
      .finally(() => {
        if (active) setInitializing(false);
      });

    return () => {
      active = false;
      client.dispose();
      if (clientRef.current === client) {
        clientRef.current = null;
      }
    };
  }, [setActiveProject, setAnalysis, setAssets, setError, setProjects]);

  async function handleCreateProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      if (activeProject && metadataProjectId === activeProject.id) {
        await persistProjectMetadata(activeProject, compositionDraft, workspaceDraft);
      }
      const project = await createAndSaveProject(projectName || t("projects.defaultName"));
      const nextProjects = [project, ...projects];
      setProjects(nextProjects);
      setActiveProject(project);
      setAssets([]);
      setProjectName("");
      setAppMessage({ key: "projects.created" });
    } catch (createError: unknown) {
      setError(createError instanceof Error ? createError.message : t("projects.createError"));
    }
  }

  async function handleSelectProject(project: Project) {
    if (activeProject && metadataProjectId === activeProject.id) {
      await persistProjectMetadata(activeProject, compositionDraft, workspaceDraft);
    }
    const storedProject = await projectRepository.getProject(project.id) ?? project;
    setActiveProject(storedProject);
    setAssets([]);
    setAppMessage(null);
    setError(null);
    const storedAssets = await projectRepository.listAssets(project.id);
    setAssets(storedAssets);
    for (const asset of storedAssets) {
      const cached = await getCachedAnalysis(asset);
      if (cached) setAnalysis(cached);
    }
  }

  async function handleAttachDirectory() {
    if (!activeProject) return;
    try {
      const result = await attachDirectory(activeProject);
      if (!result.storage.mode || result.storage.mode !== "filesystem") {
        setAppMessage({ key: "projects.folderNotAvailable" });
        return;
      }
      setActiveProject(result);
      setProjects(projects.map((project) => project.id === result.id ? result : project));
      setAppMessage({ key: "projects.folderConnected" });
    } catch (attachError: unknown) {
      setError(attachError instanceof Error ? attachError.message : t("projects.folderError"));
    }
  }

  async function handleFile(role: AssetRole, file: File | undefined) {
    if (!file || !activeProject) return;
    setPendingFiles((current) => ({ ...current, [role]: file }));
    const client = clientRef.current;
    if (!client) {
      setError(t("progress.workerNotReady"));
      setPendingFiles((current) => ({ ...current, [role]: undefined }));
      return;
    }
    setBusyRole(role);
    setAnalysisStatus("loading", t("progress.analysisStarting"));
    setError(null);
    try {
      const result = await importAndAnalyzeAsset(
        activeProject,
        role,
        file,
        client,
        (reason: AssetFallbackReason) => {
          const reasonMessage = reason.type === "projectFolderNotAttached"
            ? t("images.folderNotAttached")
            : reason.type === "projectFolderUnavailable"
              ? t("images.folderUnavailable")
              : reason.details
                ? t("images.folderWriteFailed", { details: reason.details })
                : t("images.folderWriteFailedGeneric");
          return window.confirm(`${reasonMessage}\n\n${t("images.consentTitle")}`);
        },
        (progress) => setAnalysisStatus(
          "loading",
          `${t(progressKeys[progress.stage])} · ${progress.completed}/${progress.total}`,
        ),
      );
      if (!result) {
        setAnalysisStatus("idle", "");
        setAppMessage({ key: "images.consentDeclined" });
        return;
      }
      setActiveProject(result.project);
      setProjects(projects.map((project) => project.id === result.project.id ? result.project : project));
      setAssets([...assets.filter((asset) => asset.role !== role), result.asset]);
      setAnalysis(result.analysis);
      setAnalysisStatus("ready", t("progress.analysisReady"));
      setAppMessage(result.warning
        ? { key: "analysis.localFallbackNotice" }
        : { key: "analysis.imageSaved", role });
    } catch (uploadError: unknown) {
      setAnalysisStatus("error", "");
      setError(uploadError instanceof Error ? uploadError.message : t("images.fileSaveError"));
    } finally {
      setBusyRole(null);
      setPendingFiles((current) => ({ ...current, [role]: undefined }));
      const input = inputRefs[role].current;
      if (input) input.value = "";
    }
  }

  async function handleSaveComposition() {
    if (!activeProject) return;
    const errors = validateCompositionPlan(compositionDraft);
    if (errors.length > 0) {
      setCompositionFeedback({ kind: "geometry", key: errors[0] });
      return;
    }
    const parsed = compositionPlanSchema.safeParse(compositionDraft);
    if (!parsed.success) {
      setCompositionFeedback({ kind: "validation" });
      return;
    }
    try {
      await persistProjectMetadata(activeProject, parsed.data, workspaceDraft);
      setCompositionDraft(parsed.data);
      setCompositionFeedback({ kind: "saved" });
    } catch (saveError: unknown) {
      setCompositionFeedback({
        kind: "error",
        details: saveError instanceof Error ? saveError.message : undefined,
      });
    }
  }

  useEffect(() => {
    document.title = t("app.documentTitle");
    document.documentElement.lang = i18n.resolvedLanguage ?? "en";
    document.querySelector('meta[name="description"]')
      ?.setAttribute("content", t("app.documentDescription"));
  }, [i18n.language, i18n.resolvedLanguage, t]);

  function formatCompositionSummary(): string {
    const summary = compositionSummary(compositionDraft);
    if (summary.type === "error") return t(summary.message);
    if (summary.type === "none") return t("composition.summaryNoGrid");
    if (summary.type === "diagonals") return t("composition.summaryDiagonals");
    if (summary.type === "metric") {
      return t("composition.summaryMetric", {
        ...summary,
        cellCm: new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 }).format(summary.cellCm),
      });
    }
    if (summary.widthSpacing === null || summary.heightSpacing === null) {
      return t("composition.summaryGridMissingSize", summary);
    }
    const options = {
      ...summary,
      widthSpacing: new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 }).format(summary.widthSpacing),
      heightSpacing: new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 }).format(summary.heightSpacing),
    };
    return t(
      compositionDraft.grid.mode === "custom" ? "composition.summaryCustomGrid" : "composition.summaryGrid",
      options,
    );
  }

  function getCompositionFeedbackText(): string {
    if (!compositionFeedback) return formatCompositionSummary();
    switch (compositionFeedback.kind) {
      case "autoSaved":
        return t("composition.autoSaved");
      case "saved":
        return t("composition.saved");
      case "validation":
        return t("composition.validation");
      case "geometry":
        return t(compositionFeedback.key);
      case "error":
        return compositionFeedback.details
          ? `${t("composition.saveError")} ${compositionFeedback.details}`
          : t("composition.saveError");
    }
  }

  const compositionFeedbackKind: StatusKind =
    compositionFeedback?.kind === "geometry" || compositionFeedback?.kind === "validation"
      ? "warning"
      : compositionFeedback?.kind === "error" ? "failure" : "neutral";

  const themeOptions: Array<SegmentedOption<ThemePreference>> = appearanceOptions.map((option) => ({
    value: option.value,
    label: t(option.labelKey),
    icon: option.icon,
  }));

  if (initializing) {
    return (
      <main className="on-sheet grid min-h-screen place-items-center bg-canvas text-muted">
        {t("app.loading")}
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-frame lg:grid lg:h-screen lg:grid-rows-[auto_minmax(0,1fr)]">
      <header className="on-frame flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2 px-[18px] py-2">
        <h1 className="type-wordmark">
          Line <span className="font-medium italic text-honey">&</span> Tone
        </h1>
        <p className="type-meta text-muted">{t("app.description")}</p>
        <span className="grow" />
        <span className="type-meta inline-flex items-center gap-[6px] text-muted">
          <Icon icon={Lock} size={14} />
          {t("app.localProcessing")}
        </span>
        <div className="w-[150px]">
          <Select
            id="language-select"
            aria-label={t("app.language")}
            value={i18n.resolvedLanguage ?? "en"}
            onChange={(event) => void i18n.changeLanguage(event.target.value as SupportedLanguage)}
          >
            {supportedLanguages.map((language) => (
              <option key={language} value={language}>
                {t(languageNameKeys[language])}
              </option>
            ))}
          </Select>
        </div>
        <Segmented
          label={t("app.appearance")}
          labelHidden
          value={themePreference}
          options={themeOptions}
          onChange={setThemePreference}
        />
      </header>

      <div className="lg:grid lg:min-h-0 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="on-frame grid min-w-0 grid-cols-1 content-start gap-5 px-[14px] pb-4 pt-1 lg:overflow-y-auto">
          <section>
            <p className="type-label px-1 text-muted">{t("projects.heading")}</p>
            <form className="mt-2 flex items-center gap-2" onSubmit={handleCreateProject}>
              <TextInput
                value={projectName}
                onChange={(event) => setProjectName(event.target.value)}
                aria-label={t("projects.name")}
                placeholder={t("projects.namePlaceholder")}
              />
              <IconButton
                type="submit"
                icon={Plus}
                variant="secondary"
                label={t("projects.create")}
                tooltipAlign="end"
              />
            </form>
            <div className="mt-3 grid gap-1">
              {projects.length === 0 ? (
                <p className="type-meta px-1 text-muted">{t("projects.none")}</p>
              ) : projects.map((project) => (
                <ProjectCard
                  key={project.id}
                  project={project}
                  active={project.id === activeProject?.id}
                  onSelect={() => void handleSelectProject(project)}
                />
              ))}
            </div>
          </section>
          {activeProject && (
            <nav aria-label={t("app.navigation")}>
              <p className="type-label px-1 text-muted max-lg:sr-only">{t("app.navigation")}</p>
              <div className="mt-2 grid gap-1 max-lg:mt-0 max-lg:flex max-lg:overflow-x-auto max-lg:p-[3px]">
                {([
                  ["step-images", "app.stepImages"],
                  ["step-composition", "app.stepComposition"],
                  ["step-tone-lab", "app.stepToneLab"],
                  ["step-palette", "app.stepPalette"],
                  ["step-paint-planning", "app.stepPaint"],
                ] as const).map(([id, key]) => (
                  <a
                    key={id}
                    href={`#${id}`}
                    className="rounded-[14px] px-3 py-2 font-medium transition-colors duration-150 hover:bg-sunken max-lg:shrink-0 max-lg:whitespace-nowrap"
                  >
                    {t(key)}
                  </a>
                ))}
              </div>
            </nav>
          )}
        </aside>

        <main className="on-sheet min-w-0 rounded-t-sheet bg-canvas px-4 py-5 sm:px-8 sm:py-[30px] lg:overflow-y-auto lg:rounded-tr-none">
          <div className="mx-auto grid max-w-[1120px] grid-cols-1 gap-8">
            {!activeProject ? (
              <ViewHeader
                level={2}
                title={t("projects.startHeading")}
                lead={t("projects.startDescription")}
                status={error && <StatusMessage kind="failure">{error}</StatusMessage>}
              />
            ) : (
              <>
                <ViewHeader
                  level={2}
                  eyebrow={t("projects.active")}
                  title={activeProject.name}
                  lead={`${t("projects.storage")}: ${
                    activeProject.storage.mode === "filesystem" ? t("projects.folder") : t("projects.fallback")
                  }`}
                  actions={(
                    <Button
                      icon={FolderOpen}
                      onClick={() => void handleAttachDirectory()}
                      disabled={!directoryPickerAvailable()}
                    >
                      {t("projects.attach")}
                    </Button>
                  )}
                  status={(
                    <div className="grid justify-items-start gap-2">
                      {!directoryPickerAvailable() && (
                        <p className="type-meta text-muted">{t("projects.folderUnavailable")}</p>
                      )}
                      {appMessage && (
                        <StatusMessage kind={appMessageKinds[appMessage.key]}>
                          {appMessage.role
                            ? t(appMessage.key, { role: t(roleKey(appMessage.role)) })
                            : t(appMessage.key)}
                        </StatusMessage>
                      )}
                      {error && <StatusMessage kind="failure">{error}</StatusMessage>}
                    </div>
                  )}
                />

                <Surface id="step-images" aria-labelledby="images-heading">
                  <SectionHeader
                    id="images-heading"
                    title={t("images.heading")}
                    description={t("images.description")}
                    actions={(
                      <StatusMessage>
                        {analysisStatus === "loading"
                          ? progressLabel
                          : analysisStatus === "ready" ? t("progress.analysisReady") : t("progress.ready")}
                      </StatusMessage>
                    )}
                  />
                  <div className="mt-6 grid gap-6 md:grid-cols-2">
                    {(["reference", "artwork"] as const).map((role) => (
                      <div key={role} className="grid min-w-0 content-start gap-3">
                        <DropZone
                          title={t(roleUploadKey(role))}
                          formats={`${t("images.dropHint")} ${t("images.acceptedTypes")}`}
                          actionLabel={busyRole === role ? t("progress.processing") : t("images.choose")}
                          rejectedMessage={`${t("images.unsupportedFile")} ${t("images.acceptedTypes")}`}
                          accept={imageAccept}
                          disabled={busyRole !== null}
                          inputRef={inputRefs[role]}
                          onFile={(file) => void handleFile(role, file)}
                        />
                        <ProjectImagePreview
                          project={activeProject}
                          role={role}
                          asset={assets.find((asset) => asset.role === role)}
                          pendingFile={pendingFiles[role]}
                        />
                      </div>
                    ))}
                  </div>
                </Surface>

                <Surface id="step-composition" aria-labelledby="composition-heading">
                  <SectionHeader
                    id="composition-heading"
                    title={t("composition.heading")}
                    description={t("composition.description")}
                    actions={(
                      <Button
                        variant="primary"
                        onClick={() => void handleSaveComposition()}
                        disabled={validateCompositionPlan(compositionDraft).length > 0}
                      >
                        {t("composition.save")}
                      </Button>
                    )}
                  />
                  <div className="mt-6 grid gap-4 sm:grid-cols-2">
                    <Field label={t("composition.aspect")}>
                      <Select
                        value={compositionDraft.aspect}
                        onChange={(event) => setCompositionDraft({
                          ...compositionDraft,
                          aspect: event.target.value as CompositionPlan["aspect"],
                        })}
                      >
                        <option value="free">{t("composition.aspectFree")}</option>
                        <option value="1:1">{t("composition.aspectSquare")}</option>
                        <option value="3:2">{t("composition.aspectLandscape32")}</option>
                        <option value="4:3">{t("composition.aspectLandscape43")}</option>
                        <option value="16:9">{t("composition.aspectPanorama")}</option>
                        <option value="2:3">{t("composition.aspectPortrait")}</option>
                        <option value="custom">{t("composition.aspectCustom")}</option>
                      </Select>
                    </Field>
                    <Field label={t("composition.grid")}>
                      <Select
                        value={compositionDraft.grid.mode}
                        onChange={(event) => setCompositionDraft({
                          ...compositionDraft,
                          grid: { ...compositionDraft.grid, mode: event.target.value as GridMode },
                        })}
                      >
                        <option value="thirds">{t("composition.gridThirds")}</option>
                        <option value="quarters">{t("composition.gridQuarters")}</option>
                        <option value="6x6">{t("composition.gridSix")}</option>
                        <option value="8x8">{t("composition.gridEight")}</option>
                        <option value="10x10">{t("composition.gridTen")}</option>
                        <option value="custom">{t("composition.gridCustom")}</option>
                        <option value="metric">{t("composition.gridMetric")}</option>
                        <option value="diagonals">{t("composition.gridDiagonals")}</option>
                        <option value="none">{t("composition.gridNone")}</option>
                      </Select>
                    </Field>
                    <Field label={t("composition.width")}>
                      <NumberInput
                        unit="cm"
                        min="0.1"
                        step="any"
                        value={compositionDraft.widthCm ?? ""}
                        onChange={(event) => setCompositionDraft({
                          ...compositionDraft,
                          widthCm: event.target.value === "" ? null : Number(event.target.value),
                        })}
                      />
                    </Field>
                    <Field label={t("composition.height")}>
                      <NumberInput
                        unit="cm"
                        min="0.1"
                        step="any"
                        value={compositionDraft.heightCm ?? ""}
                        onChange={(event) => setCompositionDraft({
                          ...compositionDraft,
                          heightCm: event.target.value === "" ? null : Number(event.target.value),
                        })}
                      />
                    </Field>
                  </div>
                  <div className="mt-6 grid gap-4 border-t border-line pt-5">
                    <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
                      <Segmented
                        label={t("composition.frameMode")}
                        value={compositionDraft.crop.mode}
                        options={[
                          { value: "crop", label: t("composition.modeCrop") },
                          { value: "canvas", label: t("composition.modeCanvas") },
                        ]}
                        onChange={(mode) => setCompositionDraft({
                          ...compositionDraft,
                          crop: {
                            ...compositionDraft.crop,
                            mode,
                            scale: mode === "crop"
                              ? Math.min(1, compositionDraft.crop.scale)
                              : Math.max(1, compositionDraft.crop.scale),
                          },
                        })}
                      />
                      <p className="type-meta max-w-[48ch] pb-1 text-muted">{t("composition.frameHelp")}</p>
                    </div>
                    <div className="grid gap-x-6 gap-y-4 xl:grid-cols-3">
                      <Slider
                        label={t("composition.frameScale")}
                        min={compositionDraft.crop.mode === "crop" ? 0.25 : 1}
                        max={compositionDraft.crop.mode === "crop" ? 1 : 2.5}
                        step={0.01}
                        defaultValue={frameDefaults.scale}
                        value={compositionDraft.crop.scale}
                        onChange={(scale) => setCompositionDraft({
                          ...compositionDraft,
                          crop: { ...compositionDraft.crop, scale },
                        })}
                      />
                      <Slider
                        label={t("composition.horizontalOffset")}
                        min={-1}
                        max={1}
                        step={0.01}
                        defaultValue={frameDefaults.offsetX}
                        value={compositionDraft.crop.offsetX}
                        onChange={(offsetX) => setCompositionDraft({
                          ...compositionDraft,
                          crop: { ...compositionDraft.crop, offsetX },
                        })}
                      />
                      <Slider
                        label={t("composition.verticalOffset")}
                        min={-1}
                        max={1}
                        step={0.01}
                        defaultValue={frameDefaults.offsetY}
                        value={compositionDraft.crop.offsetY}
                        onChange={(offsetY) => setCompositionDraft({
                          ...compositionDraft,
                          crop: { ...compositionDraft.crop, offsetY },
                        })}
                      />
                    </div>
                  </div>
                  {compositionDraft.grid.mode === "custom" && (
                    <div className="mt-5 flex flex-wrap gap-x-6 gap-y-4">
                      <Stepper
                        label={t("composition.columns")}
                        min={1}
                        max={100}
                        value={compositionDraft.grid.columns}
                        onChange={(columns) => setCompositionDraft({
                          ...compositionDraft,
                          grid: { ...compositionDraft.grid, columns },
                        })}
                      />
                      <Stepper
                        label={t("composition.rows")}
                        min={1}
                        max={100}
                        value={compositionDraft.grid.rows}
                        onChange={(rows) => setCompositionDraft({
                          ...compositionDraft,
                          grid: { ...compositionDraft.grid, rows },
                        })}
                      />
                    </div>
                  )}
                  {compositionDraft.grid.mode === "metric" && (
                    <Field label={t("composition.cell")} className="mt-5 max-w-sm">
                      <NumberInput
                        unit="cm"
                        min="0.1"
                        step="any"
                        value={compositionDraft.grid.cellCm ?? ""}
                        onChange={(event) => setCompositionDraft({
                          ...compositionDraft,
                          grid: {
                            ...compositionDraft.grid,
                            cellCm: event.target.value === "" ? null : Number(event.target.value),
                          },
                        })}
                      />
                    </Field>
                  )}
                  <div className="mt-5">
                    <StatusMessage kind={compositionFeedbackKind}>{getCompositionFeedbackText()}</StatusMessage>
                  </div>
                  <div className="mt-5 grid gap-6 md:grid-cols-2">
                    {(["reference", "artwork"] as const).map((role) => (
                      <CompositionPreview
                        key={`${role}-${assets.find((asset) => asset.role === role)?.id ?? "empty"}`}
                        project={activeProject}
                        asset={assets.find((asset) => asset.role === role)}
                        plan={compositionDraft}
                        onCropFrameChange={role === "reference" ? updateCropFrame : undefined}
                      />
                    ))}
                  </div>
                </Surface>

                <Surface id="step-analysis" aria-labelledby="analysis-heading">
                  <SectionHeader id="analysis-heading" title={t("analysis.heading")} />
                  <div className="mt-5 divide-y divide-line">
                    {assets.length === 0 ? (
                      <p className="text-muted">{t("analysis.empty")}</p>
                    ) : assets.map((asset) => (
                      <AssetCard key={asset.id} asset={asset} analysis={analyses[asset.id]} />
                    ))}
                  </div>
                </Surface>

                <Surface id="step-tone-lab" aria-labelledby="tone-lab-heading">
                  <ToneLab
                    project={activeProject}
                    assets={assets}
                    analyses={analyses}
                    client={clientRef.current}
                  />
                </Surface>

                <PaletteWorkspace
                  key={`${activeProject.id}:${assets.map((asset) => `${asset.role}:${asset.id}`).sort().join("|")}`}
                  project={activeProject}
                  assets={assets}
                  composition={compositionDraft}
                  client={clientRef.current}
                  preferences={workspaceDraft.palette}
                  onPreferencesChange={updatePalettePreferences}
                  paintPreferences={workspaceDraft.paint}
                  onPaintPreferencesChange={updatePaintPreferences}
                />
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
