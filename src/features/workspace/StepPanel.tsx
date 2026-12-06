import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { LinkButton } from "../../ui";
import { nextStep, previousStep, stepHash, stepIds, stepNumber, type StepId } from "./steps";
import { useActiveStep } from "./useActiveStep";

export function stepHeadingId(step: StepId): string {
  return `step-heading-${step}`;
}

/**
 * One workflow step on the sheet: its number, title and purpose, its single
 * status region, its content and the way to the neighbouring steps. A step
 * that is not open stays in the page, hidden, so its work is kept.
 */
export function StepPanel({
  step,
  lead,
  status,
  children,
}: {
  step: StepId;
  lead: ReactNode;
  status?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const active = useActiveStep() === step;
  const previous = previousStep(step);
  const next = nextStep(step);

  return (
    <section
      id={`panel-${step}`}
      data-ui="step-panel"
      hidden={!active}
      aria-labelledby={stepHeadingId(step)}
      className="grid min-w-0 grid-cols-1 gap-6"
    >
      <header
        data-ui="view-header"
        className="grid min-w-0 gap-x-8 gap-y-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-end"
      >
        <div className="min-w-0">
          <p data-type-role="eyebrow" className="type-eyebrow mb-[6px] text-muted">
            {t("workspace.stepOf", { number: stepNumber(step), total: stepIds.length })}
          </p>
          <h2
            id={stepHeadingId(step)}
            tabIndex={-1}
            data-type-role="display"
            className="type-display break-words rounded-[4px] text-ink"
          >
            {t(`workspace.steps.${step}`)}
          </h2>
          <p data-type-role="lead" className="type-lead mt-2 max-w-[62ch] text-muted">{lead}</p>
        </div>
        <div data-ui="step-status" className="grid min-w-0 justify-items-start gap-2 lg:justify-items-end">
          {status}
        </div>
      </header>

      {children}

      <nav aria-label={t("workspace.stepActions")} className="flex flex-wrap items-center justify-between gap-3">
        {previous ? (
          <LinkButton variant="quiet" icon={ArrowLeft} href={stepHash(previous)}>
            {t("workspace.previous", { step: t(`workspace.steps.${previous}`) })}
          </LinkButton>
        ) : <span />}
        {next && (
          <LinkButton trailingIcon={ArrowRight} href={stepHash(next)}>
            {t("workspace.next", { step: t(`workspace.steps.${next}`) })}
          </LinkButton>
        )}
      </nav>
    </section>
  );
}
