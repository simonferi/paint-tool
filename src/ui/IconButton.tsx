import type { ButtonHTMLAttributes } from "react";
import { cx } from "./cx";
import { Icon, type IconGlyph } from "./Icon";

export type IconButtonVariant = "quiet" | "secondary" | "primary" | "destructive";

const variants: Record<IconButtonVariant, string> = {
  quiet: "border-transparent bg-transparent text-ink enabled:hover:bg-sunken",
  secondary: "border-line-control bg-control text-ink enabled:hover:border-line-strong enabled:hover:bg-sunken",
  primary: "border-accent bg-accent text-on-accent enabled:hover:border-accent-hover enabled:hover:bg-accent-hover",
  destructive: "border-transparent bg-transparent text-danger enabled:hover:bg-danger-soft",
};

export type IconButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "className" | "children" | "aria-label" | "title"
> & {
  icon: IconGlyph;
  /** The accessible name, also shown as the tooltip on hover and keyboard focus. */
  label: string;
  variant?: IconButtonVariant;
  /** Which edge of the button the tooltip lines up with. */
  tooltipAlign?: "start" | "center" | "end";
  /** A square button that sits inside another control, such as a stepper. */
  inset?: boolean;
};

export function IconButton({
  icon,
  label,
  variant = "quiet",
  tooltipAlign = "center",
  inset = false,
  type = "button",
  ...rest
}: IconButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      aria-label={label}
      data-ui="icon-button"
      data-variant={variant}
      data-tooltip={label}
      data-tooltip-align={tooltipAlign}
      className={cx(
        "ui-tooltip inline-flex shrink-0 cursor-pointer items-center justify-center border transition-colors duration-150",
        "disabled:cursor-not-allowed disabled:text-subtle",
        inset ? "h-full w-[34px] rounded-[9px]" : "size-control rounded-full",
        variants[variant],
      )}
    >
      <Icon icon={icon} />
    </button>
  );
}
