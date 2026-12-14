import type { CartLine, MenuProduct } from "../types/catalog";
import {
  buildExtrasLabel,
  buildRemovedLabel,
  cartModifiersFromQuantities,
  modifiersTotalPrice,
  productDisplayMeta,
  productDisplayPrice,
  type ModifierQuantities,
} from "./menu-pricing";
import { buildProductSelections, getSelectedSizeOption, getSelectedSauceOption, sizeVariantCartLabel, variantOptionCartLabel, type ProductSelection } from "./product-size";

function buildVariantCartLabel(
  product: MenuProduct,
  selections: ProductSelection[],
  metaLabel: string | null,
): string | undefined {
  const parts: string[] = [];
  const sizeOption = getSelectedSizeOption(product, selections);
  const sauceOption = getSelectedSauceOption(product, selections);

  if (sizeOption) parts.push(sizeVariantCartLabel(sizeOption));
  if (sauceOption) parts.push(variantOptionCartLabel(sauceOption));

  if (parts.length > 0) return parts.join(", ");
  return metaLabel ?? undefined;
}

export function productToCartLine(
  product: MenuProduct,
  selections: ProductSelection[] = buildProductSelections(product),
  modifierQuantities: ModifierQuantities = {},
  excludedIngredientIds: string[] = [],
): CartLine {
  const metaLabel = productDisplayMeta(product, selections);
  const basePrice = productDisplayPrice(product, selections);
  const extrasTotal = modifiersTotalPrice(product, modifierQuantities);

  return {
    productId: product.id,
    categoryId: product.categoryId,
    imageUrl: product.imageUrl,
    name: product.name,
    quantity: 1,
    unitPrice: basePrice + extrasTotal,
    selections,
    modifiers: cartModifiersFromQuantities(product, modifierQuantities),
    variantLabel: buildVariantCartLabel(product, selections, metaLabel),
    extrasLabel: buildExtrasLabel(product, modifierQuantities),
    excludedIngredientIds: excludedIngredientIds.length > 0 ? excludedIngredientIds : undefined,
    removedLabel: buildRemovedLabel(product, excludedIngredientIds),
  };
}
