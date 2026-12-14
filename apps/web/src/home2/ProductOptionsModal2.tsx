import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { CartLine, MenuProduct } from "../types/catalog";
import { productImageUrl, ADDON_PLACEHOLDER_IMAGE } from "../data/placeholder-images";
import { isVeganProduct, VEGAN_ICON_URL } from "../data/brand-assets";
import { publicAssetUrl } from "../utils/public-asset-url";
import {
  getExtrasModifierGroup,
  modifiersTotalPrice,
  productDisplayMeta,
  productDisplayPrice,
  type ModifierQuantities,
} from "../utils/menu-pricing";
import {
  buildProductSelections,
  defaultSauceOptionId,
  defaultSizeOptionId,
  getSauceVariantGroup,
  getSizeVariantGroup,
  productCategoryLabel,
} from "../utils/product-size";
import { productQuantityMeta } from "../utils/product-quantity";
import { productToCartLine } from "../utils/product-to-cart-line";
import { lockPageScroll } from "../utils/lock-page-scroll";
import { ProductSizePicker } from "./ProductSizePicker2";
import { ProductSaucePicker } from "./ProductSaucePicker2";

const DEFAULT_ADDON_MAX_QUANTITY = 5;
const EMPTY_MODIFIER_QUANTITIES: ModifierQuantities = {};

const EMPTY_EXCLUDED_IDS: string[] = [];

type ProductOptionsModalProps = {
  product: MenuProduct;
  open: boolean;
  onClose: () => void;
  onConfirm: (line: CartLine) => void;
  onSizeChange?: (sizeId: string) => void;
  onSauceChange?: (sauceId: string) => void;
  initialSizeId?: string | null;
  initialSauceId?: string | null;
  initialModifierQuantities?: ModifierQuantities;
  initialExcludedIds?: string[];
};

export function ProductOptionsModal({
  product,
  open,
  onClose,
  onConfirm,
  onSizeChange,
  onSauceChange,
  initialSizeId,
  initialSauceId,
  initialModifierQuantities = EMPTY_MODIFIER_QUANTITIES,
  initialExcludedIds = EMPTY_EXCLUDED_IDS,
}: ProductOptionsModalProps) {
  const sizeGroup = getSizeVariantGroup(product);
  const sauceGroup = getSauceVariantGroup(product);
  const extrasGroup = getExtrasModifierGroup(product);
  const removables = product.removableIngredients?.filter((r) => !r.hidden) ?? [];
  const hasAddons = (extrasGroup?.modifiers.length ?? 0) > 0;
  const hasRemovables = removables.length > 0;
  const categoryLabel = productCategoryLabel(product);

  const [selectedSizeId, setSelectedSizeId] = useState(() => initialSizeId ?? defaultSizeOptionId(product));
  const [selectedSauceId, setSelectedSauceId] = useState(() => initialSauceId ?? defaultSauceOptionId(product));
  const [modifierQuantities, setModifierQuantities] = useState<ModifierQuantities>(() => ({ ...initialModifierQuantities }));
  const [excludedIds, setExcludedIds] = useState<Set<string>>(() => new Set(initialExcludedIds));
  const [mode, setMode] = useState<"add" | "remove">("add");

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return;
    setSelectedSizeId(initialSizeId ?? defaultSizeOptionId(product));
    setSelectedSauceId(initialSauceId ?? defaultSauceOptionId(product));
    setModifierQuantities({ ...initialModifierQuantities });
    setExcludedIds(new Set(initialExcludedIds));
    setMode("add");
    // Only re-run when the modal opens or the product changes — initialSizeId/initialSauceId/
    // initialModifierQuantities/initialExcludedIds intentionally excluded to avoid re-syncing state
    // on every keystroke inside the modal (parent callbacks can produce new object/value references
    // each render).
  }, [open, product]);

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

  const selections = useMemo(
    () => buildProductSelections(product, selectedSizeId, selectedSauceId),
    [product, selectedSizeId, selectedSauceId],
  );

  const meta = productDisplayMeta(product, selections);
  const basePrice = productDisplayPrice(product, selections);
  const extrasTotal = modifiersTotalPrice(product, modifierQuantities);
  const totalPrice = basePrice + extrasTotal;

  if (!open) return null;

  function handleSizeChange(sizeId: string) {
    setSelectedSizeId(sizeId);
    onSizeChange?.(sizeId);
  }

  function handleSauceChange(sauceId: string) {
    setSelectedSauceId(sauceId);
    onSauceChange?.(sauceId);
  }

  function changeModifierQty(modifierId: string, delta: number, max: number) {
    setModifierQuantities((prev) => {
      const next = { ...prev };
      const qty = Math.max(0, Math.min(max, (next[modifierId] ?? 0) + delta));
      if (qty <= 0) delete next[modifierId];
      else next[modifierId] = qty;
      return next;
    });
  }

  function toggleExcluded(itemId: string) {
    setExcludedIds((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  }

  function handleConfirm() {
    onConfirm(productToCartLine(product, selections, modifierQuantities, [...excludedIds]));
    onClose();
  }

  return createPortal(
    <div className="product-modal" role="dialog" aria-modal="true" aria-labelledby="product-modal-title">
      <button type="button" className="product-modal__backdrop" aria-label="Закрыть" onClick={onClose} />
      <div className="product-modal__panel">
        <button type="button" className="product-modal__close" aria-label="Закрыть" onClick={onClose}>
          ×
        </button>
        <div className="product-modal__scroll">
          <div className="product-modal__head">
            <div className="product-modal__info">
              {categoryLabel ? <span className="product-modal__eyebrow">{categoryLabel}</span> : null}
              <h2 id="product-modal-title" className="product-modal__title">
                {product.name}
                {isVeganProduct(product.id) ? (
                  <img
                    src={VEGAN_ICON_URL}
                    alt=""
                    className="product-modal__vegan-icon"
                    width={20}
                    height={20}
                    draggable={false}
                  />
                ) : null}
              </h2>
              {product.description ? <p className="product-modal__desc">{product.description}</p> : null}
              {meta ? <p className="product-modal__meta">{meta}</p> : null}

              {sauceGroup ? (
                <div className="product-modal__field">
                  <span className="product-modal__field-label">Вид</span>
                  <ProductSaucePicker
                    group={sauceGroup}
                    selectedOptionId={selectedSauceId ?? sauceGroup.options[0].id}
                    onSelect={handleSauceChange}
                    disabled={product.stopped}
                  />
                </div>
              ) : null}

              {sizeGroup ? (
                <div className="product-modal__field">
                  <span className="product-modal__field-label">Размер</span>
                  <ProductSizePicker
                    product={product}
                    group={sizeGroup}
                    selectedOptionId={selectedSizeId ?? sizeGroup.options[0].id}
                    onSelect={handleSizeChange}
                    disabled={product.stopped}
                  />
                </div>
              ) : null}
            </div>

            <div
              className="product-modal__image"
              style={{
                backgroundImage: `url(${productImageUrl(product.id, product.categoryId, product.imageUrl)})`,
              }}
              aria-hidden="true"
            />
          </div>

          {hasAddons || hasRemovables ? (
            <div className="product-modal__addons">
              <div
                className="product-modal__mode-switch"
                data-active={mode}
                role="tablist"
                aria-label="Добавить или убрать"
              >
                <span className="product-modal__mode-indicator" aria-hidden="true" />
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "add"}
                  className={`product-modal__mode-pill${mode === "add" ? " is-active" : ""}`}
                  onClick={() => setMode("add")}
                >
                  Добавить
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "remove"}
                  className={`product-modal__mode-pill${mode === "remove" ? " is-active" : ""}`}
                  onClick={() => setMode("remove")}
                >
                  Убрать
                </button>
              </div>

              {mode === "add" && hasAddons && extrasGroup ? (
              <div className="product-modal__addons-grid">
                {extrasGroup.modifiers.map((modifier) => {
                  const qty = modifierQuantities[modifier.id] ?? 0;
                  const max = modifier.maxQuantity ?? DEFAULT_ADDON_MAX_QUANTITY;
                  return (
                    <div className="addon-card" key={modifier.id}>
                      <img
                        src={publicAssetUrl(modifier.imageUrl ?? ADDON_PLACEHOLDER_IMAGE)}
                        alt={modifier.name}
                        className="addon-card__image"
                        loading="lazy"
                      />
                      <div className="addon-card__info">
                        <span className="addon-card__name">{modifier.name}</span>
                        {modifier.description ? (
                          <span className="addon-card__desc">{modifier.description}</span>
                        ) : null}
                        <span className="addon-card__meta">
                          {productQuantityMeta(modifier) ? `${productQuantityMeta(modifier)} / ` : null}+
                          {modifier.price}₽
                        </span>
                      </div>
                      {qty === 0 ? (
                        <button
                          type="button"
                          className="addon-card__add"
                          disabled={modifier.stopped}
                          onClick={() => changeModifierQty(modifier.id, 1, max)}
                        >
                          Добавить
                        </button>
                      ) : (
                        <div className="addon-card__stepper">
                          <button
                            type="button"
                            className="addon-card__stepper-btn"
                            aria-label="Убрать"
                            onClick={() => changeModifierQty(modifier.id, -1, max)}
                          >
                            −
                          </button>
                          <span className="addon-card__stepper-count">{qty}</span>
                          <button
                            type="button"
                            className="addon-card__stepper-btn"
                            aria-label="Добавить ещё"
                            disabled={qty >= max}
                            onClick={() => changeModifierQty(modifier.id, 1, max)}
                          >
                            +
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              ) : null}

              {mode === "add" && !hasAddons ? (
                <p className="product-modal__addons-empty">Добавок для этого товара нет</p>
              ) : null}

              {mode === "remove" && hasRemovables ? (
                <div className="product-modal__addons-grid">
                  {removables.map((item) => {
                    const isExcluded = excludedIds.has(item.id);
                    return (
                      <div className={`addon-card${isExcluded ? " addon-card--excluded" : ""}`} key={item.id}>
                        <img
                          src={publicAssetUrl(item.imageUrl ?? ADDON_PLACEHOLDER_IMAGE)}
                          alt={item.name}
                          className="addon-card__image"
                          loading="lazy"
                        />
                        <div className="addon-card__info">
                          <span className="addon-card__name">{item.name}</span>
                        </div>
                        <button
                          type="button"
                          className="addon-card__add"
                          aria-pressed={isExcluded}
                          onClick={() => toggleExcluded(item.id)}
                        >
                          {isExcluded ? "Вернуть" : "Убрать"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : null}

              {mode === "remove" && !hasRemovables ? (
                <p className="product-modal__addons-empty">Убирать из этого товара нечего</p>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="product-modal__footer">
          <button
            type="button"
            className="product-modal__submit"
            disabled={product.stopped}
            onClick={handleConfirm}
          >
            Добавить в корзину · {totalPrice} ₽
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
