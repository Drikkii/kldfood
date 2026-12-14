/**
 * Сверка справочника с iiko (2026-12-13): загружает внешнее меню iiko (только чтение)
 * и отдаёт компактный индекс: блюда (с размерами и группами добавок), добавки, группы.
 * Админка показывает рядом с каждым id название и цену из iiko.
 */

import { config } from "../config.js";
import { mockLocations } from "../data/mock-locations.js";
import { iikoRequest, isIikoConfigured } from "./iiko-client.js";

/** Индекс меню v3: { menuId, menuName, items, modifiers, modifierGroups }. */
export function indexIikoMenu(menu, menuId, menuName) {
  const modifiers = {};
  for (const m of menu.modifiers ?? []) {
    modifiers[m.id] = { name: String(m.name ?? "").trim(), price: m.sizePrices?.[0]?.price ?? null };
  }
  const items = {};
  const modifierGroups = {};
  for (const group of menu.itemsGroups ?? menu.itemCategories ?? []) {
    for (const item of group.items ?? []) {
      const groups = (item.modifierGroups ?? []).map((g) => {
        modifierGroups[g.id] = { name: String(g.name ?? "").trim() };
        return {
          id: g.id,
          name: String(g.name ?? "").trim(),
          min: g.restrictions?.minQuantity ?? 0,
          modifierIds: (g.items ?? []).map((x) => x.id),
        };
      });
      items[item.productId] = {
        name: String(item.name ?? "").trim(),
        group: String(group.name ?? "").trim(),
        sizes: (item.sizePrices ?? []).map((s) => ({
          sizeId: s.sizeId ?? null,
          sizeName: String(s.sizeName ?? "").trim(),
          price: s.price ?? null,
        })),
        modifierGroups: groups,
      };
    }
  }
  return { ok: true, menuId: String(menuId), menuName, fetchedAt: new Date().toISOString(), items, modifiers, modifierGroups };
}

/** Какое внешнее меню берём: IIKO_EXTERNAL_MENU_ID, иначе меню с названием «сайт», иначе первое. */
function pickExternalMenu(list) {
  const wanted = config.iiko.externalMenuId;
  if (wanted) return list.find((m) => String(m.id) === String(wanted)) ?? null;
  return list.find((m) => String(m.name).trim().toLowerCase() === "сайт") ?? list[0] ?? null;
}

export async function loadIikoMenuIndex() {
  if (!isIikoConfigured()) return { ok: false, error: "iiko_not_configured" };
  const organizationId = mockLocations.find((l) => l.iikoOrganizationId)?.iikoOrganizationId;
  if (!organizationId) return { ok: false, error: "no_organization" };
  const menus = await iikoRequest("/api/2/menu", {});
  const ext = pickExternalMenu(menus.externalMenus ?? []);
  if (!ext) return { ok: false, error: "no_external_menu" };
  const menu = await iikoRequest(
    "/api/menu/v3/by_id",
    { externalMenuId: String(ext.id), organizationId },
    { timeoutSec: 45 },
  );
  return indexIikoMenu(menu, ext.id, ext.name);
}
