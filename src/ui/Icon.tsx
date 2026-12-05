import type { LucideIcon } from "lucide-react";
import { cx } from "./cx";

export type IconGlyph = LucideIcon;

/** A decorative outline icon. An icon that stands alone gets its name from IconButton. */
export function Icon({
  icon: Glyph,
  size = 16,
  className,
}: {
  icon: IconGlyph;
  size?: number;
  className?: string;
}) {
  return <Glyph aria-hidden="true" size={size} strokeWidth={1.9} className={cx("shrink-0", className)} />;
}
