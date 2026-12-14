import { useEffect } from "react";
import type { CSSProperties } from "react";
import { CartPanelContent } from "./CartPanelContent2";
import { useSession } from "../context/SessionContext";
import { lockPageScroll } from "../utils/lock-page-scroll";

const NEWBLOKNOT_URL = `${import.meta.env.BASE_URL}images/newbloknot.webp`;

type CartDrawerProps = {
  open: boolean;
  onClose: () => void;
};

/**
 * Мобильная корзина — тот же блокнот (newbloknot.webp), что и на ПК
 * (см. StickyCart2.tsx), только по центру экрана поверх затемнения, с
 * плавающей кнопкой закрытия сверху. Заголовок "Корзина"/"Очистить" и
 * весь остальной вид приходят из CartPanelContent2 + .tpl2-cart-notebook
 * в home2.css — тут ничего своего не оформляем.
 */
export function CartDrawer({ open, onClose }: CartDrawerProps) {
  const { cart } = useSession();
  const isSingleLine = cart.length === 1;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const unlock = lockPageScroll();
    window.addEventListener("keydown", onKey);
    return () => {
      unlock();
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const notebookStyle = {
    "--tpl2-newbloknot-url": `url(${NEWBLOKNOT_URL})`,
  } as CSSProperties;

  return (
    <div className="cart-drawer-root cart-drawer-root--notebook" role="presentation">
      <button type="button" className="cart-drawer-backdrop" aria-label="Закрыть корзину" onClick={onClose} />
      <div className={`cart-drawer-panel cart-drawer-panel--notebook${isSingleLine ? " cart-drawer-panel--notebook-full" : ""}`}>
        <button type="button" className="cart-drawer-panel__close cart-drawer-panel__close--notebook" onClick={onClose} aria-label="Закрыть">
          ×
        </button>
        <aside className="sticky-cart tpl2-cart-notebook" aria-label="Корзина" style={notebookStyle}>
          <CartPanelContent onNavigate={onClose} />
        </aside>
      </div>
    </div>
  );
}
