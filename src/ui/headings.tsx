import type { ReactNode } from "react";

type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

function Level({
  level,
  id,
  role,
  className,
  children,
}: {
  level: HeadingLevel;
  id?: string;
  role: string;
  className: string;
  children: ReactNode;
}) {
  const Element = `h${level}` as const;
  return <Element id={id} data-type-role={role} className={className}>{children}</Element>;
}

/** Opens a view on the sheet: the one eyebrow, the one Display title, a lead sentence and a status. */
export function ViewHeader({
  eyebrow,
  title,
  level = 1,
  lead,
  actions,
  status,
}: {
  eyebrow?: string;
  title: string;
  level?: HeadingLevel;
  lead?: ReactNode;
  actions?: ReactNode;
  status?: ReactNode;
}) {
  return (
    <header data-ui="view-header" className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          {eyebrow && <p data-type-role="eyebrow" className="type-eyebrow mb-[6px] text-muted">{eyebrow}</p>}
          <Level level={level} role="display" className="type-display break-words text-ink">{title}</Level>
          {lead && <p data-type-role="lead" className="type-lead mt-2 max-w-[62ch] text-muted">{lead}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {status}
    </header>
  );
}

/** Opens a section surface with its one Title. */
export function SectionHeader({
  title,
  id,
  level = 2,
  description,
  actions,
}: {
  title: string;
  id?: string;
  level?: HeadingLevel;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div data-ui="section-header" className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <Level level={level} id={id} role="title" className="type-title break-words text-ink">{title}</Level>
        {description && <p className="mt-1 max-w-[72ch] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** A sub-section inside a surface. */
export function Heading({
  level = 3,
  id,
  children,
}: {
  level?: HeadingLevel;
  id?: string;
  children: ReactNode;
}) {
  return <Level level={level} id={id} role="heading" className="type-heading break-words text-ink">{children}</Level>;
}

/** A group of controls or a table inside a sub-section. */
export function Subheading({
  level = 4,
  id,
  children,
}: {
  level?: HeadingLevel;
  id?: string;
  children: ReactNode;
}) {
  return <Level level={level} id={id} role="subheading" className="type-subheading break-words text-ink">{children}</Level>;
}
