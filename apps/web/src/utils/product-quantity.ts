import type { MenuProduct } from "../types/catalog";

export type ProductQuantityUnit = "g" | "ml" | "pcs";

export const PRODUCT_QUANTITY_UNITS: { id: ProductQuantityUnit; label: string }[] = [
  { id: "g", label: "г" },
  { id: "ml", label: "мл" },
  { id: "pcs", label: "шт" },
];

export function readProductQuantity(product: MenuProduct): {
  value: string;
  unit: ProductQuantityUnit;
} {
  if (product.pieceCount != null) {
    return { value: String(product.pieceCount), unit: "pcs" };
  }
  if (product.weightGrams != null) {
    return {
      value: String(product.weightGrams),
      unit: product.quantityUnit === "ml" ? "ml" : "g",
    };
  }
  return { value: "", unit: "g" };
}

export function buildQuantityPatch(
  value: string,
  unit: ProductQuantityUnit,
): Partial<Pick<MenuProduct, "weightGrams" | "pieceCount" | "quantityUnit">> {
  const trimmed = value.trim();
  if (!trimmed) {
    return { weightGrams: undefined, pieceCount: undefined, quantityUnit: undefined };
  }

  const num = Number(trimmed.replace(",", "."));
  if (!Number.isFinite(num) || num <= 0) {
    return { weightGrams: undefined, pieceCount: undefined, quantityUnit: undefined };
  }

  if (unit === "pcs") {
    return {
      pieceCount: Math.round(num),
      weightGrams: undefined,
      quantityUnit: "pcs",
    };
  }

  return {
    pieceCount: undefined,
    weightGrams: num,
    quantityUnit: unit,
  };
}

export function productQuantityMeta(
  product: Pick<MenuProduct, "pieceCount" | "weightGrams" | "quantityUnit">,
  weight?: number | null,
): string | null {
  if (product.pieceCount != null) return `${product.pieceCount} шт`;

  const amount = weight ?? product.weightGrams;
  if (amount == null) return null;
  if (product.quantityUnit === "ml") return `${amount} мл`;
  return `${amount} г`;
}
