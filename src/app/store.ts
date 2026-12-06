import { create } from "zustand";
import type { ImageAnalysis, PaletteExtraction, Project, ProjectAsset } from "../domain";

export type AnalysisStatus = "idle" | "loading" | "ready" | "error";
export type PaletteStatus = "idle" | "working" | "error";
export type PaintInventoryStatus = "loading" | "ready" | "error";

type AppState = {
  projects: Project[];
  activeProject: Project | null;
  assets: ProjectAsset[];
  analyses: Record<string, ImageAnalysis>;
  analysisStatus: AnalysisStatus;
  progressLabel: string;
  message: string;
  error: string | null;
  /** The palette of the open project, shared by the palette and paint-planning steps. */
  palette: PaletteExtraction | null;
  paletteStatus: PaletteStatus;
  paintCount: number;
  paintInventoryStatus: PaintInventoryStatus;
  setProjects: (projects: Project[]) => void;
  setActiveProject: (project: Project | null) => void;
  setAssets: (assets: ProjectAsset[]) => void;
  setAnalysis: (analysis: ImageAnalysis) => void;
  setAnalysisStatus: (status: AnalysisStatus, progressLabel?: string) => void;
  setMessage: (message: string) => void;
  setError: (error: string | null) => void;
  setPalette: (palette: PaletteExtraction | null) => void;
  setPaletteStatus: (paletteStatus: PaletteStatus) => void;
  setPaintInventory: (paintCount: number, paintInventoryStatus: PaintInventoryStatus) => void;
};

export const useAppStore = create<AppState>((set) => ({
  projects: [],
  activeProject: null,
  assets: [],
  analyses: {},
  analysisStatus: "idle",
  progressLabel: "",
  message: "",
  error: null,
  palette: null,
  paletteStatus: "idle",
  paintCount: 0,
  paintInventoryStatus: "loading",
  setProjects: (projects) => set({ projects }),
  setActiveProject: (activeProject) => set({ activeProject }),
  setAssets: (assets) => set({ assets }),
  setAnalysis: (analysis) => set((state) => ({
    analyses: {
      ...state.analyses,
      [analysis.assetId]: analysis,
    },
  })),
  setAnalysisStatus: (analysisStatus, progressLabel = "") => set({ analysisStatus, progressLabel }),
  setMessage: (message) => set({ message, error: null }),
  setError: (error) => set({ error }),
  setPalette: (palette) => set({ palette }),
  setPaletteStatus: (paletteStatus) => set({ paletteStatus }),
  setPaintInventory: (paintCount, paintInventoryStatus) => set({ paintCount, paintInventoryStatus }),
}));
