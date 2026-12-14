import { useSession } from "../context/SessionContext";

/**
 * «Цены обновились» (2026-12-14): цены на сайте синхронизируются с iiko, а корзина хранится
 * в браузере — если позиция подорожала/подешевела, корзина уже пересчитана, а здесь видно что именно.
 */
export function CartPriceNotice({ compact = false }: { compact?: boolean }) {
  const { priceNotice, dismissPriceNotice } = useSession();
  if (!priceNotice) return null;
  const { changed, unavailable } = priceNotice;
  return (
    <div className={`cart-price-notice${compact ? " cart-price-notice--compact" : ""}`} role="status">
      {changed.length > 0 ? (
        <>
          <strong className="cart-price-notice__title">Цены обновились</strong>
          <ul className="cart-price-notice__list">
            {changed.map((c, i) => (
              <li key={i}>
                {c.name}
                {c.label ? ` (${c.label})` : ""}: <s>{c.from} ₽</s> → <b>{c.to} ₽</b>
              </li>
            ))}
          </ul>
          <p className="cart-price-notice__hint">Сумма в корзине уже пересчитана.</p>
        </>
      ) : null}
      {unavailable.length > 0 ? (
        <p className="cart-price-notice__warn">
          Сейчас нельзя заказать: {unavailable.join(", ")}. Удалите из корзины, чтобы оформить заказ.
        </p>
      ) : null}
      <button type="button" className="cart-price-notice__close" onClick={dismissPriceNotice}>
        Понятно
      </button>
    </div>
  );
}
