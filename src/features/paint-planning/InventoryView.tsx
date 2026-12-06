import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { BookOpen, Pencil, Plus, Trash2 } from "lucide-react";
import { Button, EmptyState, IconButton, Swatch, TextInput } from "../../ui";
import type { PaintColor } from "../../domain";
import { filterPaints } from "./filterPaints";

/**
 * The paints of the project as a dense list: one row per paint, a filter,
 * and the actions that add paints, which stay in reach while the list scrolls.
 */
export function InventoryView({
  paints,
  loading,
  busy,
  onAdd,
  onImport,
  onEdit,
  onDelete,
}: {
  paints: PaintColor[];
  loading: boolean;
  busy: boolean;
  onAdd: () => void;
  onImport: () => void;
  onEdit: (paint: PaintColor) => void;
  onDelete: (paint: PaintColor) => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const toolbarRef = useRef<HTMLDivElement>(null);
  const visible = filterPaints(paints, query);
  const filtering = query.trim() !== "";
  const hasPaints = paints.length > 0;

  useEffect(() => {
    if (!hasPaints) return undefined;
    // The first paint replaces the empty state, and with it the action that opened the form.
    const timer = window.setTimeout(() => {
      if (document.activeElement === document.body) {
        toolbarRef.current?.querySelector<HTMLElement>("[data-action=add-paint]")?.focus();
      }
    });
    return () => window.clearTimeout(timer);
  }, [hasPaints]);

  if (loading) return null;

  const actions = (
    <>
      <Button icon={BookOpen} onClick={onImport}>{t("paint.importFromCatalog")}</Button>
      <Button variant="primary" icon={Plus} data-action="add-paint" onClick={onAdd}>{t("paint.addPaint")}</Button>
    </>
  );

  if (!hasPaints) {
    return <EmptyState actions={actions}>{t("paint.noPaints")}</EmptyState>;
  }

  return (
    <div data-ui="inventory" className="grid min-w-0 grid-cols-1">
      <div
        ref={toolbarRef}
        data-ui="inventory-toolbar"
        className={
          "sticky top-[var(--shell-sticky-top,0px)] z-10 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 "
          + "-mt-2 border-b border-line bg-surface py-2"
        }
      >
        <p data-ui="paint-count" aria-live="polite" className="type-label tabular-nums text-ink">
          {filtering
            ? t("paint.filterCount", { count: visible.length, total: paints.length })
            : t("paint.paintCount", { count: paints.length })}
        </p>
        <div className="min-w-[11rem] max-w-[20rem] flex-1">
          <TextInput
            aria-label={t("paint.filter")}
            placeholder={t("paint.filterPlaceholder")}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>
      </div>

      {visible.length === 0 ? (
        <div className="pt-3">
          <EmptyState actions={<Button onClick={() => setQuery("")}>{t("paint.filterClear")}</Button>}>
            {t("paint.filterEmpty", { query: query.trim() })}
          </EmptyState>
        </div>
      ) : (
        <ul data-ui="paint-list" className="grid min-w-0 grid-cols-1">
          {visible.map((paint) => (
            <li
              key={paint.id}
              data-ui="paint-row"
              className="flex min-h-[44px] min-w-0 items-center gap-3 border-b border-line py-px"
            >
              <Swatch color={paint.hex} />
              <span className="grid min-w-0 flex-1 gap-x-4 sm:grid-cols-[minmax(0,1fr)_9rem_12rem] sm:items-center">
                <span className="min-w-0 break-words font-medium">
                  {paint.manufacturer} · {paint.name}
                </span>
                <span className="type-meta min-w-0 break-words tabular-nums text-muted">
                  {paint.pigmentCode || t("paint.noCode")}
                </span>
                <span className="type-meta min-w-0 break-words text-muted">
                  {paint.opticalData
                    ? t("paint.hasSpectrum")
                    : paint.hex
                      ? t("paint.rgbOnly")
                      : t("paint.metadataOnly")}
                </span>
              </span>
              <span className="flex shrink-0 items-center">
                <IconButton
                  icon={Pencil}
                  label={paint.hex
                    ? t("paint.editPaintLabel", { name: paint.name })
                    : t("paint.editUnavailable", { name: paint.name })}
                  tooltipAlign="end"
                  onClick={() => onEdit(paint)}
                  disabled={busy || !paint.hex}
                />
                <IconButton
                  icon={Trash2}
                  variant="destructive"
                  label={t("paint.deletePaintLabel", { name: paint.name })}
                  tooltipAlign="end"
                  onClick={() => onDelete(paint)}
                  disabled={busy}
                />
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
