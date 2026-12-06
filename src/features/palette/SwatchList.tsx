import { useTranslation } from "react-i18next";
import { Grid3x3 } from "lucide-react";
import type { PaletteExtraction } from "../../domain";
import { Icon, OptionRow, Swatch } from "../../ui";

/** The share of the map a color covers, as a percentage in the given locale. */
export function areaShare(palette: PaletteExtraction, pixelCount: number, locale: string): string {
  const share = (pixelCount / (palette.width * palette.height)) * 100;
  return `${share.toLocaleString(locale, { maximumFractionDigits: 1 })}%`;
}

/**
 * The colors of the palette as the selector of the map viewer. The first
 * entry shows the numbered map; each color shows the map of its own areas.
 */
export function SwatchList({
  palette,
  selected,
  onSelect,
}: {
  palette: PaletteExtraction;
  /** The number of the color whose map is shown; null for the numbered map. */
  selected: number | null;
  onSelect: (colorNumber: number | null) => void;
}) {
  const { t, i18n } = useTranslation();
  return (
    <ul data-ui="swatch-list" aria-label={t("palette.mapSelector")} className="grid min-w-0 content-start gap-1">
      <li className="min-w-0">
        <OptionRow
          selected={selected === null}
          onSelect={() => onSelect(null)}
          leading={(
            <span
              aria-hidden="true"
              className="grid size-[30px] shrink-0 place-items-center rounded-full border border-line-control text-muted"
            >
              <Icon icon={Grid3x3} />
            </span>
          )}
          title={t("palette.numberedMap")}
          detail={t("palette.colorCount", { count: palette.colors.length })}
        />
      </li>
      {palette.colors.map((color) => (
        <li key={color.number} className="min-w-0">
          <OptionRow
            selected={selected === color.number}
            onSelect={() => onSelect(color.number)}
            leading={<Swatch size="lg" color={color.hex} />}
            title={`${color.number} · ${color.hex}`}
            detail={(
              <>
                {areaShare(palette, color.pixelCount, i18n.language)}
                {" · "}{color.pixelCount.toLocaleString(i18n.language)} {t("palette.pixels")}
              </>
            )}
          />
        </li>
      ))}
    </ul>
  );
}
