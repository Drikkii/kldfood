import { Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CartLineControls } from "./CartLineControls2";
import { LazyProductOptionsModal as ProductOptionsModal } from "./lazy-parts";
import { useSession } from "../context/SessionContext";
import { CartPriceNotice } from "../components/CartPriceNotice";
import { cartLineImageUrl } from "../data/placeholder-images";
import type { CartLine, MenuProduct } from "../types/catalog";
import { modifierQuantitiesFromCartLine } from "../utils/menu-pricing";
import { loadMenu } from "../utils/load-menu";

const EMPTY_CART_BG = `${import.meta.env.BASE_URL}images/fon33.webp`;

type CartPanelContentProps = {
  onNavigate?: () => void;
  showHeading?: boolean;
  products?: MenuProduct[];
};

export function CartPanelContent({
  onNavigate,
  showHeading = true,
  products,
}: CartPanelContentProps) {
  const { cart, cartTotal, location, clearCart, updateCartLine, refreshCartPrices } = useSession();
  // Корзина открылась — сверить цены с сервером (могли обновиться из iiko), 2026-12-14
  useEffect(() => {
    void refreshCartPrices();
  }, [refreshCartPrices]);
  const [editIndex, setEditIndex] = useState<number | null>(null);
  const [loadedProducts, setLoadedProducts] = useState<MenuProduct[]>([]);
  const locationRef = useRef<HTMLParagraphElement>(null);
  const probeRef = useRef<HTMLParagraphElement>(null);
  const [hideBrand, setHideBrand] = useState(false);

  const isEmpty = cart.length === 0;
  const catalogProducts = products && products.length > 0 ? products : loadedProducts;

  useEffect(() => {
    if (products && products.length > 0) return;
    loadMenu(location?.id ?? null)
      .then((data) => setLoadedProducts(data.products))
      .catch(() => setLoadedProducts([]));
  }, [location?.id, products]);

  // "Адрес · адрес" в одну строку — если не помещается, убираем "Адрес"
  // и оставляем только адрес. probeRef — скрытый двойник с тем же className
  // (значит и тем же шрифтом/трекингом гарантированно, без пересборки через
  // getComputedStyle().font — та строка не всегда надёжно читается обратно)
  // и ВСЕГДА полным текстом — меряем именно его, а не видимый узел, иначе
  // после скрытия бренда нечем будет проверить, что место снова появилось.
  useLayoutEffect(() => {
    const container = locationRef.current;
    const probe = probeRef.current;
    if (!container || !probe || !location) return;

    function measure() {
      if (!container || !probe) return;
      setHideBrand(probe.scrollWidth > container.clientWidth);
    }

    measure();

    const ro = new ResizeObserver(measure);
    ro.observe(container);
    return () => ro.disconnect();
  }, [location]);

  const editingLine = editIndex !== null ? cart[editIndex] : null;
  const editingProduct = editingLine
    ? catalogProducts.find((product) => product.id === editingLine.productId)
    : null;

  function handleEditConfirm(line: CartLine) {
    if (editIndex !== null && editingLine) {
      updateCartLine(editIndex, { ...line, quantity: editingLine.quantity });
    }
    setEditIndex(null);
  }

  if (isEmpty) {
    return (
      <div className="sticky-cart__empty" style={{ backgroundImage: `url(${EMPTY_CART_BG})` }}>
        <div className="sticky-cart__empty-overlay" />
        <div className="sticky-cart__empty-copy">
          <h2 className="sticky-cart__empty-heading">Корзина</h2>
          <div className="sticky-cart__empty-message">
            <p className="sticky-cart__empty-title">ваша корзина пуста</p>
            <p className="sticky-cart__empty-sub">
              Добавьте товары
              <br />
              для оформления заказа
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="sticky-cart__filled">
      {showHeading ? (
        <div className="sticky-cart__head">
          <h2 className="sticky-cart__heading">Корзина</h2>
          <button type="button" className="sticky-cart__clear" onClick={clearCart}>
            Очистить
          </button>
        </div>
      ) : null}
      {location ? (
        <p className="sticky-cart__location" ref={locationRef}>
          {!hideBrand ? <span className="sticky-cart__location-name">Адрес</span> : null}
          <span className="sticky-cart__location-address">{location.address}</span>
        </p>
      ) : null}
      {location ? (
        <p className="sticky-cart__location sticky-cart__location--probe" ref={probeRef} aria-hidden="true">
          Адрес · {location.address}
        </p>
      ) : null}
      <div className="sticky-cart__scroll">
        <ul className="sticky-cart__lines">
          {cart.map((line, index) => (
            <li key={`${line.productId}-${index}`} className="sticky-cart__line">
              <span
                className="sticky-cart__thumb"
                style={{ backgroundImage: `url(${cartLineImageUrl(line)})` }}
                aria-hidden="true"
              />
              <div className="sticky-cart__line-info">
                <span className="sticky-cart__line-name">{line.name}</span>
                {line.variantLabel ? (
                  <span className="sticky-cart__line-variant">{line.variantLabel}</span>
                ) : null}
                {line.extrasLabel ? (
                  <span className="sticky-cart__line-extras">{line.extrasLabel}</span>
                ) : null}
                {line.removedLabel ? (
                  <span className="sticky-cart__line-removed">{line.removedLabel}</span>
                ) : null}
                <span className="sticky-cart__line-price">
                  {line.unitPrice} ₽ × {line.quantity} = {line.unitPrice * line.quantity} ₽
                </span>
                <CartLineControls
                  index={index}
                  quantity={line.quantity}
                  compact
                  onEdit={() => setEditIndex(index)}
                />
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div className="sticky-cart__foot">
        <CartPriceNotice compact />
        <p className="sticky-cart__total">
          Сумма заказа: <strong>{cartTotal} ₽</strong>
        </p>
        <Link
          to="/checkout"
          className="sticky-cart__cta"
          onClick={() => {
            window.scrollTo(0, 0);
            onNavigate?.();
          }}
        >
          Оформить заказ
        </Link>
      </div>

      {editingProduct && editingLine ? (
        <Suspense fallback={null}>
        <ProductOptionsModal
          product={editingProduct}
          open={editIndex !== null}
          onClose={() => setEditIndex(null)}
          onConfirm={handleEditConfirm}
          initialSizeId={
            editingLine.selections.find((selection) => selection.groupId === "size")?.optionId
          }
          initialSauceId={
            editingLine.selections.find((selection) => selection.groupId === "sauce")?.optionId
          }
          initialModifierQuantities={modifierQuantitiesFromCartLine(editingLine)}
          initialExcludedIds={editingLine.excludedIngredientIds}
        />
        </Suspense>
      ) : null}
    </div>
  );
}
