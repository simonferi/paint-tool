import { useSyncExternalStore } from "react";
import { resolveStep, stepHash, type StepId } from "./steps";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function currentStep(): StepId {
  return resolveStep(window.location.hash);
}

/** The step the page address names. It follows the browser's back and forward actions. */
export function useActiveStep(): StepId {
  return useSyncExternalStore(subscribe, currentStep);
}

/** Opens a step by changing the page address, which also records it in the browser history. */
export function openStep(step: StepId): void {
  if (window.location.hash !== stepHash(step)) window.location.hash = stepHash(step);
}
