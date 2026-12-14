import { DONER_ICON_URL } from "../data/brand-assets";
import type { SizeIconKey } from "../types/catalog";

type DonerSizeIconProps = {
  size: SizeIconKey;
  className?: string;
};

/**
 * У денера размеры «Стандарт» и «Мега» (реальное меню 2026-11-26), а картинки рисуются
 * на ступень меньше: стандарт — как мини, мега — как стандарт (просьба Павла).
 * Сдвиг только визуальный, данные и админка не меняются.
 */
const DONER_ICON_SHIFT: Record<SizeIconKey, SizeIconKey> = { mini: "mini", standard: "mini", mega: "standard" };

/** Иконка денера — mask из dener-lun.webp, цвет через currentColor */
export function DonerSizeIcon({ size, className = "" }: DonerSizeIconProps) {
  return (
    <span
      className={`doner-size-icon${className ? ` ${className}` : ""}`}
      data-size={DONER_ICON_SHIFT[size] ?? size}
      style={{
        WebkitMaskImage: `url(${DONER_ICON_URL})`,
        maskImage: `url(${DONER_ICON_URL})`,
      }}
      aria-hidden="true"
    />
  );
}
