import type { AnchorHTMLAttributes, ReactNode } from "react";

/** A link inside running text or beside a message. */
export function TextLink({
  children,
  ...rest
}: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "className"> & { children: ReactNode }) {
  return (
    <a
      {...rest}
      data-ui="link"
      className="rounded-[4px] font-semibold text-accent-text underline underline-offset-[3px] hover:text-ink"
    >
      {children}
    </a>
  );
}

/**
 * Stands in for a result that cannot be shown yet: one sentence naming what
 * is missing, and the link or action that provides it.
 */
export function EmptyState({
  children,
  actions,
}: {
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div data-ui="empty" className="grid min-w-0 justify-items-start gap-3 py-2">
      <p className="max-w-[62ch] text-muted">{children}</p>
      {actions && <div className="flex flex-wrap items-center gap-x-4 gap-y-2">{actions}</div>}
    </div>
  );
}
