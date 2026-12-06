import type { AnchorHTMLAttributes, ButtonHTMLAttributes, MouseEvent, ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { cx } from "./cx";
import { Icon, type IconGlyph } from "./Icon";

export type ButtonVariant = "primary" | "secondary" | "quiet" | "destructive";

const base = "inline-flex min-h-control max-w-full cursor-pointer items-center justify-center gap-[7px] "
  + "rounded-full border px-4 py-1 text-center transition-colors duration-150 "
  + "disabled:cursor-not-allowed disabled:border-line disabled:bg-transparent disabled:text-subtle "
  + "aria-busy:cursor-progress";

const variants: Record<ButtonVariant, string> = {
  primary: "border-accent bg-accent font-semibold text-on-accent "
    + "enabled:hover:border-accent-hover enabled:hover:bg-accent-hover",
  secondary: "border-line-control bg-control font-semibold text-ink "
    + "enabled:hover:border-line-strong enabled:hover:bg-sunken",
  quiet: "border-transparent bg-transparent font-medium text-ink enabled:hover:bg-sunken",
  destructive: "border-line-control bg-control font-semibold text-danger "
    + "enabled:hover:border-line-strong enabled:hover:bg-danger-soft",
};

export type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className"> & {
  variant?: ButtonVariant;
  /** Shows that the work this button started is running and ignores further activation. */
  busy?: boolean;
  icon?: IconGlyph;
  children: ReactNode;
};

export function Button({
  variant = "secondary",
  busy = false,
  icon,
  type = "button",
  onClick,
  children,
  ...rest
}: ButtonProps) {
  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    if (busy) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  }

  return (
    <button
      {...rest}
      type={type}
      data-ui="button"
      data-variant={variant}
      aria-busy={busy || undefined}
      aria-disabled={busy || undefined}
      onClick={handleClick}
      className={cx(base, variants[variant])}
    >
      {busy ? <Icon icon={LoaderCircle} className="animate-spin" /> : icon && <Icon icon={icon} />}
      <span className="min-w-0">{children}</span>
    </button>
  );
}

const linkVariants: Record<"secondary" | "quiet", string> = {
  secondary: "border-line-control bg-control font-semibold text-ink hover:border-line-strong hover:bg-sunken",
  quiet: "border-transparent bg-transparent font-medium text-ink hover:bg-sunken",
};

/** A link that reads as a button: it leads somewhere instead of doing something. */
export function LinkButton({
  variant = "secondary",
  icon,
  trailingIcon,
  children,
  ...rest
}: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "className"> & {
  variant?: "secondary" | "quiet";
  icon?: IconGlyph;
  trailingIcon?: IconGlyph;
  children: ReactNode;
}) {
  return (
    <a
      {...rest}
      data-ui="link-button"
      data-variant={variant}
      className={cx(
        "inline-flex min-h-control max-w-full cursor-pointer items-center justify-center gap-[7px]",
        "rounded-full border px-4 py-1 text-center transition-colors duration-150",
        linkVariants[variant],
      )}
    >
      {icon && <Icon icon={icon} />}
      <span className="min-w-0">{children}</span>
      {trailingIcon && <Icon icon={trailingIcon} />}
    </a>
  );
}
