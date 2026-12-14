import { useEffect, useMemo, useState } from "react";
import {
  CART_UPSELL_SECTIONS,
  UPSELL_DRINKS_CATEGORY_ID,
  UPSELL_MAIN_PICKS,
  UPSELL_MAIN_SECTION_TITLE,
} from "../data/cart-upsell";
import { productImageUrl } from "../data/placeholder-images";
import { useSession } from "../context/SessionContext";
import type { MenuProduct } from "../types/catalog";
import { loadMenu } from "../utils/load-menu";
import {
  productDisplayMeta,
  productHasVisibleExtras,
  productHasVisibleRemovables,
  productPriceLabel,
} from "../utils/menu-pricing";
import { productUsesOptionsModal } from "../utils/product-size";
import { productToCartLine } from "../utils/product-to-cart-line";
import { ProductOptionsModal } from "./ProductOptionsModal";

type UpsellSection = { id: string; title: string; products: MenuProduct[] };

/** Есть ли у товара цена (товары без цены не предлагаем — их нельзя заказать). */
function hasPrice(product: MenuProduct): boolean {
  if (product.priceFrom != null || product.basePrice != null) return true;
  return (product.variantGroups ?? []).some((g) => g.options.some((o) => o.price > 0));
}

/**
 * Первые N позиций категории по порядку меню, без «дублей» вида
 * «Шаурма курица» + «Шаурма курица Fire hit» — берём разные блюда.
 */
function pickMain(products: MenuProduct[], categoryId: string, count: number): MenuProduct[] {
  const picked: MenuProduct[] = [];
  for (const product of products) {
    if (picked.length >= count) break;
    if (product.categoryId !== categoryId || product.stopped) continue;
    const name = product.name.toLowerCase();
    if (picked.some((p) => name.includes(p.name.toLowerCase()))) continue;
    picked.push(product);
  }
  return picked;
}

/** Блоки допродажи в зависимости от того, что уже лежит в корзине. */
export function buildUpsellSections(products: MenuProduct[], cartCategoryIds: Set<string>): UpsellSection[] {
  const available = products.filter(hasPrice);
  const hasMain = UPSELL_MAIN_PICKS.some((m) => cartCategoryIds.has(m.categoryId));
  const hasDrink = cartCategoryIds.has(UPSELL_DRINKS_CATEGORY_ID);

  let rest: UpsellSection[] = CART_UPSELL_SECTIONS.map((section) => ({
    id: section.id,
    title: section.title,
    products: section.categoryIds.flatMap((categoryId) =>
      available.filter((product) => product.categoryId === categoryId),
    ),
  }));
  // Напиток уже взяли — напитки в конец; нет — остаются первыми.
  if (hasDrink) {
    rest = [
      ...rest.filter((s) => s.id !== UPSELL_DRINKS_CATEGORY_ID),
      ...rest.filter((s) => s.id === UPSELL_DRINKS_CATEGORY_ID),
    ];
  }

  const sections: UpsellSection[] = [];
  if (!hasMain) {
    sections.push({
      id: "main",
      title: UPSELL_MAIN_SECTION_TITLE,
      products: UPSELL_MAIN_PICKS.flatMap((m) => pickMain(available, m.categoryId, m.count)),
    });
  }
  sections.push(...rest);
  return sections.filter((section) => section.products.length > 0);
}

type CartUpsellProps = {
  variant?: "cart" | "checkout";
  heading?: string;
};

type CartUpsellCardProps = {
  product: MenuProduct;
  cartQuantity: number;
  compact?: boolean;
  onAdd: (product: MenuProduct) => void;
};

function CartUpsellCard({ product, cartQuantity, compact, onAdd }: CartUpsellCardProps) {
  const priceLabel = productPriceLabel(product);
  const meta = productDisplayMeta(product);

  return (
    <article className={`cart-upsell-card${compact ? " cart-upsell-card--compact" : ""}`}>
      <div
        className="cart-upsell-card__image"
        style={{
          backgroundImage: `url(${productImageUrl(product.id, product.categoryId, product.imageUrl)})`,
        }}
        aria-hidden="true"
      />
      <div className="cart-upsell-card__body">
        <h4 className="cart-upsell-card__name">{product.name}</h4>
        {meta ? <p className="cart-upsell-card__meta">{meta}</p> : null}
        <div className="cart-upsell-card__foot">
          <span className="cart-upsell-card__price">{priceLabel}</span>
          <button
            type="button"
            className={`cart-upsell-card__btn${cartQuantity > 0 ? " cart-upsell-card__btn--plus" : ""}`}
            disabled={product.stopped}
            onClick={() => onAdd(product)}
            aria-label={cartQuantity > 0 ? "Добавить ещё" : "Выбрать"}
          >
            {cartQuantity > 0 ? (
              <span className="cart-upsell-card__plus" aria-hidden="true" />
            ) : (
              "Выбрать"
            )}
          </button>
        </div>
      </div>
    </article>
  );
}

export function CartUpsell({ variant = "cart", heading }: CartUpsellProps) {
  const { location, cart, addToCart } = useSession();
  const [products, setProducts] = useState<MenuProduct[]>([]);
  const [modalProduct, setModalProduct] = useState<MenuProduct | null>(null);
  const compact = variant === "checkout";
  const title = heading ?? (variant === "checkout" ? "Рекомендуем попробовать" : "Ничего не забыл?");

  useEffect(() => {
    loadMenu(location?.id ?? null).then((data) => setProducts(data.products));
  }, [location?.id]);

  const cartQtyByProduct = useMemo(() => {
    const map = new Map<string, number>();
    for (const line of cart) {
      map.set(line.productId, (map.get(line.productId) ?? 0) + line.quantity);
    }
    return map;
  }, [cart]);

  // Категории того, что уже в корзине (по id товара из меню).
  const cartCategoryIds = useMemo(() => {
    const byId = new Map(products.map((p) => [p.id, p.categoryId]));
    const set = new Set<string>();
    for (const line of cart) {
      const categoryId = byId.get(line.productId);
      if (categoryId) set.add(categoryId);
    }
    return set;
  }, [cart, products]);

  const sections = useMemo(
    () => buildUpsellSections(products, cartCategoryIds),
    [products, cartCategoryIds],
  );

  if (sections.length === 0) return null;

  function onAdd(product: MenuProduct) {
    const needsModal =
      productUsesOptionsModal(product) ||
      productHasVisibleExtras(product) ||
      productHasVisibleRemovables(product);
    if (needsModal) {
      setModalProduct(product);
      return;
    }
    addToCart(productToCartLine(product));
  }

  return (
    <section
      className={`cart-upsell${compact ? " cart-upsell--checkout" : ""}`}
      aria-label="Добавить к заказу"
    >
      <h3 className="cart-upsell__heading">{title}</h3>
      {sections.map((section) => (
        <div key={section.id} className="cart-upsell__section">
          <h4 className="cart-upsell__section-title">{section.title}</h4>
          <div
            className={
              compact ? "cart-upsell__grid cart-upsell__grid--checkout" : "cart-upsell__scroll-row"
            }
            aria-label={section.title}
          >
            {section.products.map((product) => (
              <CartUpsellCard
                key={product.id}
                product={product}
                cartQuantity={cartQtyByProduct.get(product.id) ?? 0}
                compact={compact}
                onAdd={onAdd}
              />
            ))}
          </div>
        </div>
      ))}

      {modalProduct ? (
        <ProductOptionsModal
          product={modalProduct}
          open={modalProduct != null}
          onClose={() => setModalProduct(null)}
          onConfirm={(line) => {
            addToCart(line);
            setModalProduct(null);
          }}
        />
      ) : null}
    </section>
  );
}
