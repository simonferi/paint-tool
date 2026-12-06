import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { cx } from "./cx";
import { Icon } from "./Icon";

/**
 * One entry of a list that selects what a neighbouring pane shows. The
 * selected entry is marked by weight, an outline and a check, and reported
 * as pressed.
 */
export function OptionRow({
  selected,
  onSelect,
  leading,
  title,
  detail,
}: {
  selected: boolean;
  onSelect: () => void;
  /** A swatch or an icon in front of the text. */
  leading?: ReactNode;
  title: ReactNode;
  detail?: ReactNode;
}) {
  return (
    <button
      type="button"
      data-ui="option-row"
      aria-pressed={selected}
      onClick={onSelect}
      className={cx(
        "flex w-full min-w-0 cursor-pointer items-center gap-3 rounded-full border py-[5px] pl-[7px] pr-3",
        "text-left transition-colors duration-150",
        selected ? "border-line-control bg-raised" : "border-transparent hover:bg-sunken",
      )}
    >
      {leading}
      <span className="grid min-w-0 flex-1 tabular-nums">
        <span className={cx("truncate", selected ? "font-bold" : "font-medium")}>{title}</span>
        {detail && <span className="type-meta truncate text-muted">{detail}</span>}
      </span>
      {selected && <Icon icon={Check} />}
    </button>
  );
}
