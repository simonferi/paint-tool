import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useAppStore } from "./store";
import { ProjectSwitcher, type ProjectNotice } from "./ProjectSwitcher";
import { TopBar } from "./TopBar";
import {
  attachDirectory,
  createAndSaveProject,
  getCachedAnalysis,
  importAndAnalyzeAsset,
} from "../application/project-service";
import { ImageProcessingClient } from "../image-processing/client";
import {
  defaultCompositionPlan,
  defaultProjectWorkspace,
  type AssetRole,
  type CompositionPlan,
  type Project,
  type ProjectWorkspace,
} from "../domain";
import { projectRepository } from "../storage";
import type { AssetFallbackReason } from "../storage/asset-storage";
import { directoryPickerAvailable } from "../storage/filesystem-types";
import { CompositionStep } from "../features/composition/CompositionStep";
import { validateCompositionPlan } from "../features/composition/geometry";
import { ImagesStep, type ImageNotice } from "../features/images/ImagesStep";
import { PaintPlanningWorkspace } from "../features/paint-planning/PaintPlanningWorkspace";
import { PaletteWorkspace } from "../features/palette/PaletteWorkspace";
import { ToneLab } from "../features/tone-lab/ToneLab";
import type { SettingsSaveState } from "../features/workspace/SaveState";
import { StepNavigation } from "../features/workspace/StepNavigation";
import { stepHeadingId } from "../features/workspace/StepPanel";
import { deriveStepStates } from "../features/workspace/steps";
import { openStep, useActiveStep } from "../features/workspace/useActiveStep";
import type { AnalysisProgress } from "../image-processing/client";
import i18nInstance from "../i18n";
import {
  Button,
  Field,
  StatusMessage,
  Surface,
  TextInput,
  ViewHeader,
  type StatusKind,
} from "../ui";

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

type ProjectNoticeKey =
  | "projects.created"
  | "projects.folderNotAvailable"
  | "projects.folderConnected";

const projectNoticeKinds: Record<ProjectNoticeKey, StatusKind> = {
  "projects.created": "success",
  "projects.folderNotAvailable": "warning",
  "projects.folderConnected": "success",
};

type ImageNoticeKey = "images.consentDeclined" | "analysis.localFallbackNotice";

/** The view shown while no project exists: one sentence on the purpose and the way to a first project. */
function StartView({
  error,
  onCreate,
}: {
  error: string | null;
  onCreate: (name: string) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      if (await onCreate(name)) setName("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto grid max-w-[640px] grid-cols-1 gap-6">
      <ViewHeader
        level={2}
        title={t("projects.startHeading")}
        lead={t("app.description")}
        status={error && <StatusMessage kind="failure">{error}</StatusMessage>}
      />
      <Surface>
        <form className="grid min-w-0 gap-3" onSubmit={(event) => void handleSubmit(event)}>
          <div className="flex min-w-0 flex-wrap items-end gap-3">
            <Field label={t("projects.name")} className="min-w-[14rem] flex-1">
              <TextInput value={name} maxLength={120} onChange={(event) => setName(event.target.value)} />
            </Field>
            <Button type="submit" variant="primary" disabled={busy}>{t("projects.create")}</Button>
          </div>
          <p className="type-meta max-w-[62ch] text-muted">{t("projects.startDescription")}</p>
        </form>
      </Surface>
    </div>
  );
}

export function App() {
  const { t, i18n } = useTranslation();
  const [projectNotice, setProjectNotice] = useState<ProjectNoticeKey | null>(null);
  const [imageNotice, setImageNotice] = useState<{ role: AssetRole; key: ImageNoticeKey } | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [savedRole, setSavedRole] = useState<AssetRole | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [busyRole, setBusyRole] = useState<AssetRole | null>(null);
  const [pendingFiles, setPendingFiles] = useState<Partial<Record<AssetRole, File>>>({});
  const [compositionDraft, setCompositionDraft] = useState<CompositionPlan>(defaultCompositionPlan);
  const [workspaceDraft, setWorkspaceDraft] = useState<ProjectWorkspace>(defaultProjectWorkspace);
  const [metadataProjectId, setMetadataProjectId] = useState<Project["id"] | null>(null);
  const [saveOutcome, setSaveOutcome] = useState<SettingsSaveState>({ kind: "idle" });
  const inputRefs = {
    reference: useRef<HTMLInputElement>(null),
    artwork: useRef<HTMLInputElement>(null),
  };
  const clientRef = useRef<ImageProcessingClient | null>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const activeStep = useActiveStep();
  const shownStep = useRef(activeStep);
  const {
    projects,
    activeProject,
    assets,
    analyses,
    progressLabel,
    error,
    palette,
    paletteStatus,
    paintCount,
    paintInventoryStatus,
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
    setWorkspaceDraft((current) => ({
      ...current,
      palette: { ...current.palette, ...update },
    }));
  }, []);
  const updatePaintPreferences = useCallback((
    update: Partial<ProjectWorkspace["paint"]>,
  ) => {
    setWorkspaceDraft((current) => ({
      ...current,
      paint: { ...current.paint, ...update },
    }));
  }, []);
  const updateCropFrame = useCallback((crop: CompositionPlan["crop"]) => {
    setCompositionDraft((current) => ({ ...current, crop }));
  }, []);

  useEffect(() => {
    const project = useAppStore.getState().activeProject;
    if (project && project.id === activeProjectId) {
      setCompositionDraft(structuredClone(project.composition ?? defaultCompositionPlan));
      setWorkspaceDraft(structuredClone(project.workspace ?? defaultProjectWorkspace));
      setMetadataProjectId(project.id);
      setSaveOutcome({ kind: "idle" });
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
    setSaveOutcome({ kind: "saving" });
    const timer = window.setTimeout(() => {
      const project = useAppStore.getState().activeProject;
      if (!project || project.id !== projectId) return;
      persistProjectMetadata(project, compositionDraft, workspaceDraft)
        .then(() => setSaveOutcome({ kind: "saved" }))
        .catch((saveError: unknown) => {
          setSaveOutcome({
            kind: "failed",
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

  function clearImageFeedback() {
    setImageNotice(null);
    setImageError(null);
    setSavedRole(null);
    setAnalysisStatus("idle", "");
  }

  async function handleCreateProject(name: string): Promise<boolean> {
    try {
      if (activeProject && metadataProjectId === activeProject.id) {
        await persistProjectMetadata(activeProject, compositionDraft, workspaceDraft);
      }
      const project = await createAndSaveProject(name || t("projects.defaultName"));
      const nextProjects = [project, ...projects];
      setProjects(nextProjects);
      setActiveProject(project);
      setAssets([]);
      clearImageFeedback();
      setError(null);
      setProjectNotice("projects.created");
      openStep("images");
      return true;
    } catch (createError: unknown) {
      setError(createError instanceof Error ? createError.message : t("projects.createError"));
      return false;
    }
  }

  async function handleSelectProject(project: Project) {
    if (activeProject && metadataProjectId === activeProject.id) {
      await persistProjectMetadata(activeProject, compositionDraft, workspaceDraft);
    }
    const storedProject = await projectRepository.getProject(project.id) ?? project;
    setActiveProject(storedProject);
    setAssets([]);
    setProjectNotice(null);
    clearImageFeedback();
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
        setProjectNotice("projects.folderNotAvailable");
        return;
      }
      setActiveProject(result);
      setProjects(projects.map((project) => project.id === result.id ? result : project));
      setError(null);
      setProjectNotice("projects.folderConnected");
    } catch (attachError: unknown) {
      setError(attachError instanceof Error ? attachError.message : t("projects.folderError"));
    }
  }

  async function handleFile(role: AssetRole, file: File | undefined) {
    if (!file || !activeProject) return;
    setPendingFiles((current) => ({ ...current, [role]: file }));
    // The note that follows creating a project asks for an image; with one chosen it has done its work.
    setProjectNotice((current) => current === "projects.created" ? null : current);
    setImageNotice(null);
    setSavedRole(null);
    const client = clientRef.current;
    if (!client) {
      setImageError(t("progress.workerNotReady"));
      setPendingFiles((current) => ({ ...current, [role]: undefined }));
      return;
    }
    setBusyRole(role);
    setAnalysisStatus("loading", t("progress.analysisStarting"));
    setImageError(null);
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
        setImageNotice({ role, key: "images.consentDeclined" });
        return;
      }
      setActiveProject(result.project);
      setProjects(projects.map((project) => project.id === result.project.id ? result.project : project));
      setAssets([...assets.filter((asset) => asset.role !== role), result.asset]);
      setAnalysis(result.analysis);
      setAnalysisStatus("ready", t("progress.analysisReady"));
      setSavedRole(role);
      if (result.warning) setImageNotice({ role, key: "analysis.localFallbackNotice" });
    } catch (uploadError: unknown) {
      setAnalysisStatus("error", "");
      setImageError(uploadError instanceof Error ? uploadError.message : t("images.fileSaveError"));
    } finally {
      setBusyRole(null);
      setPendingFiles((current) => ({ ...current, [role]: undefined }));
      const input = inputRefs[role].current;
      if (input) input.value = "";
    }
  }

  useEffect(() => {
    document.title = t("app.documentTitle");
    document.documentElement.lang = i18n.resolvedLanguage ?? "en";
    document.querySelector('meta[name="description"]')
      ?.setAttribute("content", t("app.documentDescription"));
  }, [i18n.language, i18n.resolvedLanguage, t]);

  useEffect(() => {
    if (shownStep.current === activeStep) return;
    shownStep.current = activeStep;
    sheetRef.current?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
    document.getElementById(stepHeadingId(activeStep))?.focus({ preventScroll: true });
  }, [activeStep]);

  const compositionValid = useMemo(
    () => validateCompositionPlan(compositionDraft).length === 0,
    [compositionDraft],
  );
  const saveState: SettingsSaveState = compositionValid ? saveOutcome : { kind: "blocked" };

  const stepStates = useMemo(() => deriveStepStates({
    hasReference: assets.some((asset) => asset.role === "reference"),
    hasArtwork: assets.some((asset) => asset.role === "artwork"),
    hasAnalysis: assets.some((asset) => analyses[asset.id] !== undefined),
    imageWork: analysisStatus === "loading" ? "working" : analysisStatus === "error" ? "failed" : "idle",
    composition: compositionDraft,
    paletteStatus,
    paletteColors: palette ? palette.colors.length : null,
    paintStatus: paintInventoryStatus,
    paintCount,
  }), [
    analyses,
    analysisStatus,
    assets,
    compositionDraft,
    paintCount,
    paintInventoryStatus,
    palette,
    paletteStatus,
  ]);

  if (initializing) {
    return (
      <main className="on-sheet grid min-h-screen place-items-center bg-canvas text-muted">
        {t("app.loading")}
      </main>
    );
  }

  const notice: ProjectNotice | null = error
    ? { kind: "failure", text: error }
    : projectNotice
      ? { kind: projectNoticeKinds[projectNotice], text: t(projectNotice) }
      : null;

  const imagesStatus: { kind: StatusKind; text: string } = imageError
    ? { kind: "failure", text: imageError }
    : analysisStatus === "loading"
      ? { kind: "neutral", text: progressLabel }
      : savedRole
        ? { kind: "success", text: t("analysis.imageSaved", { role: t(roleKey(savedRole)) }) }
        : { kind: "neutral", text: t("progress.ready") };

  const slotNotice: ImageNotice | null = imageNotice
    ? { role: imageNotice.role, kind: "warning", text: t(imageNotice.key) }
    : null;

  const sheet = "on-sheet min-w-0 rounded-t-sheet bg-canvas px-4 py-5 sm:px-8 sm:py-[30px] lg:overflow-y-auto";

  return (
    <div className="min-h-screen bg-frame lg:grid lg:h-screen lg:grid-rows-[auto_minmax(0,1fr)]">
      <TopBar>
        {activeProject && (
          <ProjectSwitcher
            projects={projects}
            activeProject={activeProject}
            notice={notice}
            folderAccessAvailable={directoryPickerAvailable()}
            onSelect={handleSelectProject}
            onCreate={handleCreateProject}
            onAttachFolder={handleAttachDirectory}
          />
        )}
      </TopBar>

      {!activeProject ? (
        <main className={sheet}>
          <StartView error={error} onCreate={handleCreateProject} />
        </main>
      ) : (
        <div className="lg:grid lg:min-h-0 lg:grid-cols-[232px_minmax(0,1fr)]">
          <StepNavigation states={stepStates} />
          <main ref={sheetRef} className={`${sheet} lg:rounded-tr-none`}>
            <div className="mx-auto max-w-[1024px]">
              <ImagesStep
                project={activeProject}
                assets={assets}
                pendingFiles={pendingFiles}
                busyRole={busyRole}
                inputRefs={inputRefs}
                status={imagesStatus}
                notice={slotNotice}
                onFile={(role, file) => void handleFile(role, file)}
              />
              <CompositionStep
                project={activeProject}
                assets={assets}
                plan={compositionDraft}
                saveState={saveState}
                onPlanChange={setCompositionDraft}
                onCropFrameChange={updateCropFrame}
              />
              <ToneLab
                project={activeProject}
                assets={assets}
                analyses={analyses}
                client={clientRef.current}
              />
              <PaletteWorkspace
                key={`${activeProject.id}:${assets.map((asset) => `${asset.role}:${asset.id}`).sort().join("|")}`}
                project={activeProject}
                assets={assets}
                composition={compositionDraft}
                client={clientRef.current}
                preferences={workspaceDraft.palette}
                saveState={saveState}
                onPreferencesChange={updatePalettePreferences}
              />
              <PaintPlanningWorkspace
                key={activeProject.id}
                project={activeProject}
                preferences={workspaceDraft.paint}
                saveState={saveState}
                onPreferencesChange={updatePaintPreferences}
              />
            </div>
          </main>
        </div>
      )}
    </div>
  );
}
