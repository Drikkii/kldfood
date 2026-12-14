/**
 * Источник меню — локальный каталог (menu-seed.json) + стоп-лист по точке.
 * Позже: синк меню и стоп-листа из iiko (/api/menu/v3/by_id, /api/1/stop_lists).
 */

import { listMenuCategories, listMenuProducts } from "./menu-store.js";

/** productId, `${productId}:${optionId}` или `${productId}:mod:${modifierId}` */
const stopListByLocation = {
  "loc-2": new Set(["fries-classic", "shawarma-chicken:mod:extra-bacon"]),
};

/**
 * @param {string | undefined | null} locationId
 */
export function getCatalogForLocation(locationId) {
  const stopped = stopListByLocation[locationId ?? ""] ?? new Set();
  const categories = listMenuCategories();
  const products = listMenuProducts()
    .filter((p) => !p.hidden)
    .map((p) => ({
      ...p,
      // stopped из точечного стоп-листа по точке ИЛИ уже сохранённый в
      // товаре (ручной переключатель/синк с кассой) — раньше тут было
      // только `stopped.has(p.id)`, что затирало сохранённое значение.
      stopped: Boolean(p.stopped) || stopped.has(p.id),
      variantGroups: p.variantGroups?.map((g) => ({
        ...g,
        options: g.options.map((o) => ({
          ...o,
          stopped: Boolean(o.stopped) || stopped.has(`${p.id}:${o.id}`),
        })),
      })),
      modifierGroups: p.modifierGroups?.map((g) => ({
        ...g,
        modifiers: g.modifiers
          .filter((m) => !m.hidden)
          .map((m) => ({
            ...m,
            stopped: Boolean(m.stopped) || stopped.has(`${p.id}:mod:${m.id}`),
          })),
      })),
      removableIngredients: p.removableIngredients?.filter((r) => !r.hidden),
    }));

  return {
    source: "local",
    syncedAt: new Date().toISOString(),
    locationId: locationId ?? null,
    categories,
    products,
  };
}

/**
 * @param {string} locationId
 * @param {string} productId
 */
export function getProductSnapshot(locationId, productId) {
  const { products } = getCatalogForLocation(locationId);
  return products.find((p) => p.id === productId) ?? null;
}
