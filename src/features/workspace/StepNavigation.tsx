import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Check, LoaderCircle, TriangleAlert } from "lucide-react";
import { Icon } from "../../ui";
import { stepHash, stepIds, stepNumber, type StepId, type StepStatus, type StepSummary } from "./steps";
import { useActiveStep } from "./useActiveStep";

const stateIcons = {
  complete: Check,
  attention: TriangleAlert,
  working: LoaderCircle,
} as const;

/**
 * The workflow steps on the frame: a rail beside the sheet on wide screens, a
 * strip above it on narrow ones. Each entry is a link to its step's address.
 */
export function StepNavigation({ states }: { states: Record<StepId, StepStatus> }) {
  const { t } = useTranslation();
  const active = useActiveStep();
  const navRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLOListElement>(null);

  function summaryText(summary: StepSummary): string {
    const labels = Object.fromEntries(
      Object.entries(summary.labels ?? {}).map(([name, key]) => [name, t(key)]),
    );
    return t(summary.key, { ...summary.values, ...labels });
  }

  useEffect(() => {
    const list = listRef.current;
    const current = list?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!list || !current || list.scrollWidth <= list.clientWidth) return;
    list.scrollTo({ left: current.offsetLeft - (list.clientWidth - current.offsetWidth) / 2 });
  }, [active]);

  useEffect(() => {
    // Content that sticks below the strip needs to know how tall the strip is.
    const nav = navRef.current;
    if (!nav) return undefined;
    const wide = window.matchMedia("(min-width: 1024px)");
    const root = document.documentElement;
    const update = () => {
      root.style.setProperty("--shell-sticky-top", wide.matches ? "0px" : `${nav.offsetHeight}px`);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(nav);
    wide.addEventListener("change", update);
    return () => {
      observer.disconnect();
      wide.removeEventListener("change", update);
      root.style.removeProperty("--shell-sticky-top");
    };
  }, []);

  return (
    <nav
      ref={navRef}
      aria-label={t("app.navigation")}
      data-ui="step-navigation"
      className="on-frame z-20 min-w-0 bg-frame px-[14px] pb-2 pt-1 max-lg:sticky max-lg:top-0 lg:overflow-y-auto lg:pb-4"
    >
      <p className="type-label px-1 text-muted max-lg:sr-only">{t("app.navigation")}</p>
      <ol
        ref={listRef}
        // Positioned, so that the visually hidden step numbers scroll with the strip and do not widen the page.
        className="relative flex min-w-0 gap-1 overflow-x-auto p-[3px] lg:mt-2 lg:grid lg:overflow-visible"
      >
        {stepIds.map((step) => {
          const current = step === active;
          const { state, summary } = states[step];
          const icon = state === "complete" || state === "attention" || state === "working"
            ? stateIcons[state]
            : null;
          return (
            <li key={step} className="min-w-0 max-lg:shrink-0">
              <a
                href={stepHash(step)}
                aria-current={current ? "step" : undefined}
                data-state={state}
                className={`flex min-w-0 items-start gap-[10px] rounded-[14px] border px-3 py-2 transition-colors duration-150 ${
                  current ? "on-sheet border-line-control bg-raised" : "border-transparent hover:bg-sunken"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`type-label mt-px grid size-[22px] shrink-0 place-items-center rounded-full tabular-nums ${
                    current ? "bg-accent text-on-accent" : "border border-line-control text-muted"
                  }`}
                >
                  {stepNumber(step)}
                </span>
                <span className="grid min-w-0 gap-px">
                  <span className={`max-lg:whitespace-nowrap ${current ? "font-bold" : "font-medium"}`}>
                    <span className="sr-only">{stepNumber(step)}. </span>
                    {t(`workspace.steps.${step}`)}
                  </span>
                  <span className="type-meta flex min-w-0 items-start gap-[5px] text-muted">
                    {icon && (
                      <Icon icon={icon} size={13} className={`mt-[2px] ${state === "working" ? "animate-spin" : ""}`} />
                    )}
                    <span className="min-w-0 max-lg:whitespace-nowrap">
                      <span data-ui="step-state">{t(`workspace.state.${state}`)}</span>
                      {summary && <span data-ui="step-summary" className="max-lg:hidden"> · {summaryText(summary)}</span>}
                    </span>
                  </span>
                </span>
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
