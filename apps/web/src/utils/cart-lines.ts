import type { CartLine } from "../types/catalog";

function normalizeLine(line: CartLine): CartLine {
  return {
    ...line,
    selections: line.selections ?? [],
    modifiers: line.modifiers ?? [],
    // Отсортировано — иначе те же самые убранные ингредиенты, но выбранные
    // в другом порядке (Set хранит порядок добавления), считались бы
    // разными строками в JSON.stringify-сравнении ниже.
    excludedIngredientIds: [...(line.excludedIngredientIds ?? [])].sort(),
  };
}

export function cartLinesMatch(a: CartLine, b: CartLine): boolean {
  return (
    a.productId === b.productId &&
    a.unitPrice === b.unitPrice &&
    JSON.stringify(a.selections) === JSON.stringify(b.selections) &&
    JSON.stringify(a.modifiers) === JSON.stringify(b.modifiers) &&
    JSON.stringify(a.excludedIngredientIds) === JSON.stringify(b.excludedIngredientIds) &&
    (a.variantLabel ?? "") === (b.variantLabel ?? "") &&
    (a.extrasLabel ?? "") === (b.extrasLabel ?? "")
  );
}

export function mergeCartLine(cart: CartLine[], line: CartLine): CartLine[] {
  const next = cart.map(normalizeLine);
  const incoming = normalizeLine(line);
  const index = next.findIndex((item) => cartLinesMatch(item, incoming));

  if (index >= 0) {
    return next.map((item, i) =>
      i === index ? { ...item, quantity: item.quantity + incoming.quantity } : item,
    );
  }

  return [...next, incoming];
}

/** Строки корзины в формате API заказа (цены не передаются — их считает сервер). */
export function cartItemsForApi(cart: CartLine[]) {
  return cart.map(({ productId, quantity, selections, modifiers, excludedIngredientIds }) => ({
    productId,
    quantity,
    selections,
    modifiers: modifiers?.length ? modifiers : undefined,
    excludedIngredientIds: excludedIngredientIds?.length ? excludedIngredientIds : undefined,
  }));
}

/** Та же позиция (товар + размер + допы), без учёта цены и количества. */
export function cartLineIdentity(line: CartLine) {
  const l = normalizeLine(line);
  return JSON.stringify([l.productId, l.selections, l.modifiers, l.excludedIngredientIds]);
}

export function normalizeCartLines(cart: CartLine[] | undefined): CartLine[] {
  return (cart ?? []).map(normalizeLine);
}
