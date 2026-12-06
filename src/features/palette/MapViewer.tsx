import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Download } from "lucide-react";
import type { CompositionPlan, PaletteExtraction } from "../../domain";
import { Button, Mount, Swatch, Switch } from "../../ui";
import { drawPaletteMap } from "./palette-map";
import { areaShare } from "./SwatchList";

/**
 * Shows one map at a time: the numbered map, or the map of the selected
 * color. The export action downloads the map that is on screen.
 */
export function MapViewer({
  palette,
  composition,
  colorNumber,
  showContours,
  onShowContoursChange,
  onExportError,
}: {
  palette: PaletteExtraction;
  composition: CompositionPlan;
  /** The color whose map is shown; null for the numbered map. */
  colorNumber: number | null;
  showContours: boolean;
  onShowContoursChange: (showContours: boolean) => void;
  onExportError: (message: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const color = palette.colors.find((item) => item.number === colorNumber);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) drawPaletteMap(canvas, palette, composition, color?.number, showContours);
  }, [color, composition, palette, showContours]);

  function handleDownload() {
    const canvas = canvasRef.current;
    if (!canvas) {
      onExportError(t("palette.canvasUnavailable"));
      return;
    }
    const fileName = color
      ? `palettaszin-${String(color.number).padStart(2, "0")}-${color.hex.slice(1).toUpperCase()}.png`
      : "szamozott-szinpaletta.png";

    try {
      canvas.toBlob((blob) => {
        if (!blob) {
          onExportError(t("palette.pngUnsupported"));
          return;
        }

        let url: string | null = null;
        try {
          url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          link.download = fileName;
          document.body.append(link);
          link.click();
          link.remove();
          window.setTimeout(() => {
            if (url) URL.revokeObjectURL(url);
          }, 1000);
        } catch (downloadError: unknown) {
          if (url) URL.revokeObjectURL(url);
          onExportError(downloadError instanceof Error
            ? t("palette.pngDownloadError", { details: downloadError.message })
            : t("palette.pngDownloadFailed"));
        }
      }, "image/png");
    } catch (downloadError: unknown) {
      onExportError(downloadError instanceof Error
        ? t("palette.pngExportError", { details: downloadError.message })
        : t("palette.pngExportFailed"));
    }
  }

  return (
    <figure data-ui="map-viewer" className="grid min-w-0 content-start gap-3">
      <figcaption className="flex min-w-0 flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="grid min-w-0 flex-1 basis-[14rem] gap-px">
          <p data-ui="map-caption" className="type-subheading flex min-w-0 items-center gap-2 tabular-nums text-ink">
            {color && <Swatch color={color.hex} />}
            <span className="min-w-0 break-words">
              {color
                ? t("palette.colorMapCaption", {
                  number: color.number,
                  hex: color.hex,
                  share: areaShare(palette, color.pixelCount, i18n.language),
                })
                : t("palette.numberedMap")}
            </span>
          </p>
          <p className="type-meta text-muted">
            {color ? t("palette.perColorDescription") : t("palette.numberedDescription")}
          </p>
        </div>
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-4 gap-y-2">
          <Switch label={t("palette.showContours")} checked={showContours} onChange={onShowContoursChange} />
          <Button
            icon={Download}
            onClick={handleDownload}
            aria-label={color ? t("palette.downloadColor", { number: color.number }) : t("palette.downloadNumbered")}
          >
            {t("palette.download")}
          </Button>
        </div>
      </figcaption>
      <Mount className="grid place-items-center p-3">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={color
            ? t("palette.perColorMapAlt", { number: color.number })
            : t("palette.numberedMapAlt", { count: palette.colors.length })}
          className="block h-auto max-h-[max(16rem,calc(100dvh-32rem))] w-full object-contain"
        />
      </Mount>
    </figure>
  );
}
