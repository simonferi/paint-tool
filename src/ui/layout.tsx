import type { ComponentProps, CSSProperties, HTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";

/** One section of the workspace: a sheet of paper with an edge and a resting shadow. */
export function Surface({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLElement> & { children: ReactNode }) {
  return (
    <section
      {...rest}
      data-ui="surface"
      className={cx(
        "min-w-0 scroll-mt-6 rounded-surface border border-line bg-surface p-6 shadow-surface max-sm:p-[18px]",
        className,
      )}
    >
      {children}
    </section>
  );
}

/** The neutral grey mount behind an image or a map. */
export function Mount({
  className,
  children,
  ...rest
}: ComponentProps<"div"> & { children: ReactNode }) {
  return (
    <div
      {...rest}
      data-ui="mount"
      className={cx("min-w-0 overflow-hidden rounded-field border border-line bg-matte", className)}
    >
      {children}
    </div>
  );
}

/** A short, quiet label attached to a row or a heading. */
export function Tag({ children }: { children: ReactNode }) {
  return (
    <span
      data-ui="tag"
      className="type-meta inline-block max-w-full break-words rounded-full border border-line-control px-[9px] py-px text-muted"
    >
      {children}
    </span>
  );
}

const swatchSizes = { sm: "size-[18px]", md: "size-[22px]", lg: "size-[30px]" } as const;

/** A sample of a colour from the user's content; its value is always given as text beside it. */
export function Swatch({ color, size = "md" }: { color: string | undefined; size?: keyof typeof swatchSizes }) {
  const style: CSSProperties = { backgroundColor: color ?? "transparent" };
  return (
    <span
      aria-hidden="true"
      data-ui="swatch"
      className={cx("inline-block shrink-0 rounded-full border border-line-control", swatchSizes[size])}
      style={style}
    />
  );
}
