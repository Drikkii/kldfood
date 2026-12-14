import type { CSSProperties } from "react";
import type { MenuProduct } from "../types/catalog";
import { CartPanelContent } from "./CartPanelContent2";

const NEWBLOKNOT_URL = `${import.meta.env.BASE_URL}images/newbloknot.webp`;

type StickyCartProps = {
  products?: MenuProduct[];
};

/**
 * Блокнот с ручкой — целиком одна картинка (newbloknot.webp, 1040×1512,
 * ручка уже нарисована на месте, отдельный элемент не нужен). Пропорция
 * задаётся через aspect-ratio, контент лежит внутри через padding.
 * Фон картинки — всегда, и когда корзина пуста, и когда заполнена
 * (класс .tpl2-cart-notebook на этом элементе не зависит от состояния).
 */
export function StickyCart({ products = [] }: StickyCartProps) {
  const notebookStyle = {
    "--tpl2-newbloknot-url": `url(${NEWBLOKNOT_URL})`,
  } as CSSProperties;

  return (
    <div className="sticky-cart-shell">
      <aside className="sticky-cart tpl2-cart-notebook" aria-label="Корзина" style={notebookStyle}>
        <CartPanelContent products={products} />
      </aside>
    </div>
  );
}
