import { useMemo, useState } from "react";
import type { CartLine, MenuProduct } from "../types/catalog";
import { productImageUrl } from "../data/placeholder-images";
import { isVeganProduct, VEGAN_ICON_URL } from "../data/brand-assets";
import {
  productDisplayMeta,
  productHasVisibleExtras,
  productHasVisibleRemovables,
  productPriceLabel,
} from "../utils/menu-pricing";
import {
  buildProductSelections,
  defaultSizeOptionId,
  defaultSauceOptionId,
  getSauceVariantGroup,
  getSizeVariantGroup,
  isShawarmaProduct,
  productHasSizePicker,
  productUsesOptionsModal,
} from "../utils/product-size";
import { productToCartLine } from "../utils/product-to-cart-line";
import { ProductSizePicker } from "./ProductSizePicker";
import { ProductSaucePicker } from "./ProductSaucePicker";
import { ProductOptionsModal } from "./ProductOptionsModal";

type HomeProductCardProps = {
  product: MenuProduct;
  onSelect: (line: CartLine) => void;
};

export function HomeProductCard({ product, onSelect }: HomeProductCardProps) {
  const usesOptionsModal =
    productUsesOptionsModal(product) || productHasVisibleExtras(product) || productHasVisibleRemovables(product);
  const sizeGroup = getSizeVariantGroup(product);
  const sauceGroup = getSauceVariantGroup(product);
  const hasSizePicker = productHasSizePicker(product);
  const hasSaucePicker = isShawarmaProduct(product) && sauceGroup != null && !usesOptionsModal;
  const showSizePicker = (hasSizePicker || (usesOptionsModal && sizeGroup != null)) && sizeGroup != null;

  const [selectedSizeId, setSelectedSizeId] = useState(() => defaultSizeOptionId(product));
  const [selectedSauceId, setSelectedSauceId] = useState(() => defaultSauceOptionId(product));
  const [modalOpen, setModalOpen] = useState(false);

  const selections = useMemo(
    () => buildProductSelections(product, selectedSizeId, selectedSauceId),
    [product, selectedSizeId, selectedSauceId],
  );

  const priceLabel = productPriceLabel(product, selections);
  const meta = productDisplayMeta(product, selections);

  function addDirectly() {
    onSelect(productToCartLine(product, selections));
  }

  function handleAdd() {
    if (usesOptionsModal) {
      setModalOpen(true);
      return;
    }
    addDirectly();
  }

  return (
    <>
      <article
        className={`home-product-card${showSizePicker ? " home-product-card--has-sizes" : ""}${hasSaucePicker ? " home-product-card--has-sauce" : ""}`}
      >
        <div
          className="home-product-card__image"
          style={{
            backgroundImage: `url(${productImageUrl(product.id, product.categoryId, product.imageUrl)})`,
          }}
          aria-hidden="true"
        />
        <div className="home-product-card__body">
          <div className="home-product-card__content">
            <h3 className="home-product-card__name">
              {product.name}
              {isVeganProduct(product.id) ? (
                <img
                  src={VEGAN_ICON_URL}
                  alt=""
                  className="home-product-card__vegan-icon"
                  width={20}
                  height={20}
                  draggable={false}
                />
              ) : null}
            </h3>
            {meta ? <p className="home-product-card__meta">{meta}</p> : null}
            {product.description ? (
              <p className="home-product-card__desc">{product.description}</p>
            ) : null}
          </div>
          <div className="home-product-card__actions">
            {hasSaucePicker && sauceGroup ? (
              <div className="home-product-card__sauce-slot">
                <ProductSaucePicker
                  group={sauceGroup}
                  selectedOptionId={selectedSauceId ?? sauceGroup.options[0].id}
                  onSelect={setSelectedSauceId}
                  disabled={product.stopped}
                />
              </div>
            ) : null}
            <div className="home-product-card__foot">
              <span className="home-product-card__price">{priceLabel}</span>
              {showSizePicker && sizeGroup ? (
                <ProductSizePicker
                  product={product}
                  group={sizeGroup}
                  selectedOptionId={selectedSizeId ?? sizeGroup.options[0].id}
                  onSelect={setSelectedSizeId}
                  disabled={product.stopped}
                />
              ) : null}
              <button
                type="button"
                className="home-product-card__btn"
                disabled={product.stopped}
                onClick={handleAdd}
              >
                Выбрать
              </button>
            </div>
          </div>
        </div>
      </article>

      {usesOptionsModal ? (
        <ProductOptionsModal
          product={product}
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          onConfirm={onSelect}
          onSizeChange={setSelectedSizeId}
          onSauceChange={setSelectedSauceId}
          initialSizeId={selectedSizeId}
          initialSauceId={selectedSauceId}
        />
      ) : null}
    </>
  );
}
