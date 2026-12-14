import type { MenuProduct } from "../types/catalog";
import { CartPanelContent } from "./CartPanelContent";

type StickyCartProps = {
  products?: MenuProduct[];
};

export function StickyCart({ products = [] }: StickyCartProps) {
  return (
    <div className="sticky-cart-shell">
      <aside className="sticky-cart" aria-label="Корзина">
        <CartPanelContent products={products} />
      </aside>
    </div>
  );
}
