import { useTranslation } from "react-i18next";
import { Check } from "lucide-react";
import { Icon, StatusMessage, TextLink } from "../../ui";
import { stepHash } from "./steps";

/** Where the automatic saving of the project's settings stands. */
export type SettingsSaveState =
  | { kind: "idle" | "saving" | "saved" }
  /** A composition value is invalid; nothing is saved until it is corrected. */
  | { kind: "blocked" }
  | { kind: "failed"; details?: string };

/** The save state of the project's settings, for the status region of a step that has settings. */
export function SaveState({ state, linkToComposition = false }: {
  state: SettingsSaveState;
  /** Offers the way to the step that holds the value to correct. */
  linkToComposition?: boolean;
}) {
  const { t } = useTranslation();
  if (state.kind === "failed") {
    return (
      <StatusMessage kind="failure">
        {state.details ? `${t("composition.saveError")} ${state.details}` : t("composition.saveError")}
      </StatusMessage>
    );
  }
  if (state.kind === "blocked") {
    return (
      <StatusMessage kind="warning">
        {t("workspace.notSaved")}
        {linkToComposition && (
          <> <TextLink href={stepHash("composition")}>{t("workspace.steps.composition")}</TextLink></>
        )}
      </StatusMessage>
    );
  }
  return (
    <p role="status" data-ui="save-state" className="type-meta flex min-h-[17px] items-center gap-[5px] text-muted">
      {state.kind === "saved" && <><Icon icon={Check} size={13} />{t("composition.autoSaved")}</>}
      {state.kind === "saving" && t("workspace.saving")}
    </p>
  );
}
