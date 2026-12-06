import { useTranslation } from "react-i18next";
import { Button, Dialog, Field, Select, StatusMessage } from "../../ui";
import type { loadBundledPaintCatalogs } from "../../application/paint-catalog-service";

export type BundledCatalogs = ReturnType<typeof loadBundledPaintCatalogs>;

/** Chooses one of the bundled paint catalogs and imports its paints into the inventory. */
export function CatalogImportDialog({
  open,
  catalogs,
  loading,
  selectedId,
  busy,
  error,
  onSelect,
  onImport,
  onClose,
}: {
  open: boolean;
  catalogs: BundledCatalogs;
  loading: boolean;
  selectedId: string;
  busy: boolean;
  error: string | null;
  onSelect: (catalogId: string) => void;
  onImport: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const selected = catalogs.find(({ manifest }) => manifest.catalogId === selectedId);

  return (
    <Dialog open={open} onClose={onClose} title={t("paint.importFromCatalog")} closeLabel={t("controls.close")}>
      <p className="max-w-[62ch] text-muted">{t("paint.catalogDescription")}</p>
      {error && <StatusMessage kind="failure">{error}</StatusMessage>}
      {loading ? (
        <StatusMessage>{t("paint.catalogLoading")}</StatusMessage>
      ) : catalogs.length === 0 ? (
        <StatusMessage>{t("paint.catalogEmpty")}</StatusMessage>
      ) : (
        <div className="grid min-w-0 gap-2">
          <Field label={t("paint.catalogSelect")}>
            <Select
              data-initial-focus=""
              value={selectedId}
              onChange={(event) => onSelect(event.target.value)}
              disabled={busy}
            >
              {catalogs.map(({ manifest }) => (
                <option key={manifest.catalogId} value={manifest.catalogId}>
                  {manifest.title} · v{manifest.catalogVersion}
                </option>
              ))}
            </Select>
          </Field>
          {selected && (
            <p data-ui="catalog-source" className="type-meta break-words text-muted">
              {t("paint.catalogSource", {
                source: selected.manifest.source.title,
                license: selected.manifest.source.license,
                count: selected.samples.length,
              })}
            </p>
          )}
        </div>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="quiet" onClick={onClose}>{t("controls.cancel")}</Button>
        <Button variant="primary" busy={busy} disabled={!selected} onClick={onImport}>
          {t("paint.catalogImport")}
        </Button>
      </div>
    </Dialog>
  );
}
