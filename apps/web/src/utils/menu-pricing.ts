import type { CartLine, MenuProduct, ModifierGroup } from "../types/catalog";
import {
  buildProductSelections,
  getSelectedSizeOption,
  getSizeVariantGroup,
  getVolumeVariantGroup,
  isPrimaryVariantGroup,
  isSizeVariantGroup,
  type ProductSelection,
} from "./product-size";
import { productQuantityMeta } from "./product-quantity";

export type ModifierQuantities = Record<string, number>;

export function getExtrasModifierGroup(product: MenuProduct): ModifierGroup | null {
  return product.modifierGroups?.[0] ?? null;
}

/**
 * Есть ли у товара хотя бы одна видимая добавка — если да, перед
 * добавлением в корзину нужно показать попап выбора (как у шаурмы), а не
 * добавлять сразу. Скрытые добавки уже отфильтрованы на бэкенде
 * (catalog.js), `!m.hidden` тут — подстраховка на случай fallback-меню.
 */
export function productHasVisibleExtras(product: MenuProduct): boolean {
  const group = getExtrasModifierGroup(product);
  return (group?.modifiers.some((m) => !m.hidden) ?? false);
}

/** Есть ли у товара хоть один видимый ингредиент, который можно убрать. */
export function productHasVisibleRemovables(product: MenuProduct): boolean {
  return (product.removableIngredients?.some((r) => !r.hidden) ?? false);
}

/**
 * Строка для корзины/чека вида «Без: Лук, Огурец» — без цены и веса,
 * убираемые ингредиенты на цену не влияют.
 */
export function buildRemovedLabel(product: MenuProduct, excludedIds: string[]): string | undefined {
  if (excludedIds.length === 0) return undefined;
  const names = (product.removableIngredients ?? [])
    .filter((r) => excludedIds.includes(r.id))
    .map((r) => r.name);
  return names.length > 0 ? `Без: ${names.join(", ")}` : undefined;
}

export function modifiersTotalPrice(
  product: MenuProduct,
  quantities: ModifierQuantities,
): number {
  const group = getExtrasModifierGroup(product);
  if (!group) return 0;

  let total = 0;
  for (const modifier of group.modifiers) {
    total += modifier.price * (quantities[modifier.id] ?? 0);
  }
  return total;
}

export function cartModifiersFromQuantities(
  product: MenuProduct,
  quantities: ModifierQuantities,
) {
  const group = getExtrasModifierGroup(product);
  if (!group) return [];

  return group.modifiers
    .filter((modifier) => (quantities[modifier.id] ?? 0) > 0)
    .map((modifier) => ({
      modifierId: modifier.id,
      quantity: quantities[modifier.id]!,
    }));
}

export function modifierQuantitiesFromCartLine(line: CartLine): ModifierQuantities {
  const quantities: ModifierQuantities = {};
  for (const modifier of line.modifiers) {
    quantities[modifier.modifierId] = modifier.quantity;
  }
  return quantities;
}

export function buildExtrasLabel(
  product: MenuProduct,
  quantities: ModifierQuantities,
): string | undefined {
  const group = getExtrasModifierGroup(product);
  if (!group) return undefined;

  const parts = group.modifiers
    .filter((modifier) => (quantities[modifier.id] ?? 0) > 0)
    .map((modifier) => {
      const qty = quantities[modifier.id] ?? 0;
      return qty > 1 ? `${modifier.name} ×${qty}` : modifier.name;
    });

  return parts.length > 0 ? parts.join(", ") : undefined;
}

export function defaultSelections(product: MenuProduct): ProductSelection[] {
  return buildProductSelections(product);
}

function priceFromSelections(product: MenuProduct, selections: ProductSelection[]): number {
  const groups = product.variantGroups ?? [];
  if (groups.length === 0) {
    if (product.basePrice != null) return product.basePrice;
    if (product.priceFrom != null) return product.priceFrom;
    return 0;
  }

  let sizePrice: number | null = null;
  let extras = 0;

  for (const sel of selections) {
    const group = groups.find((g) => g.id === sel.groupId);
    const opt = group?.options.find((o) => o.id === sel.optionId);
    if (!group || !opt) continue;

    if (isPrimaryVariantGroup(group)) {
      sizePrice = opt.price;
      continue;
    }

    extras += opt.priceDelta ?? opt.price ?? 0;
  }

  if (sizePrice != null) return sizePrice + extras;

  if (product.basePrice != null) return product.basePrice + extras;
  if (product.priceFrom != null) return product.priceFrom + extras;
  return extras;
}

export function productDisplayPrice(
  product: MenuProduct,
  selections: ProductSelection[] = defaultSelections(product),
): number {
  return priceFromSelections(product, selections);
}

export function productDisplayWeight(
  product: MenuProduct,
  selections: ProductSelection[] = defaultSelections(product),
): number | null {
  if (product.pieceCount != null) return null;

  const sizeOption = getSelectedSizeOption(product, selections);
  if (sizeOption?.weightGrams != null) return sizeOption.weightGrams;

  for (const sel of selections) {
    const group = product.variantGroups?.find((g) => g.id === sel.groupId);
    const opt = group?.options.find((o) => o.id === sel.optionId);
    if (opt?.weightGrams != null) return opt.weightGrams;
  }

  return product.weightGrams ?? null;
}

export function productDisplayMeta(
  product: MenuProduct,
  selections: ProductSelection[] = defaultSelections(product),
): string | null {
  // Размер в штуках (наггетсы 5/11 шт, крылья 3/5 шт) — показываем штуки выбранного размера.
  const sizeOption = getSelectedSizeOption(product, selections);
  if (sizeOption?.pieceCount != null) return `${sizeOption.pieceCount} шт`;

  const weight = productDisplayWeight(product, selections);
  return productQuantityMeta(product, weight);
}

export function productPriceLabel(
  product: MenuProduct,
  selections?: ProductSelection[],
): string {
  return `${productDisplayPrice(product, selections)} ₽`;
}

export function productMinPrice(product: MenuProduct): number {
  const sizeGroup = getSizeVariantGroup(product);
  if (sizeGroup && sizeGroup.options.length > 0) {
    return Math.min(...sizeGroup.options.map((o) => o.price));
  }
  const volumeGroup = getVolumeVariantGroup(product);
  if (volumeGroup && volumeGroup.options.length > 0) {
    return Math.min(...volumeGroup.options.map((o) => o.price));
  }
  if (product.basePrice != null) return product.basePrice;
  if (product.priceFrom != null) return product.priceFrom;
  return productDisplayPrice(product);
}

export function categoryMinPrice(products: MenuProduct[]): number | null {
  if (products.length === 0) return null;
  return Math.min(...products.map(productMinPrice));
}
