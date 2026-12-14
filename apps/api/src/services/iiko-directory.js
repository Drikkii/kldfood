/**
 * Справочник id iiko для повторяющихся сущностей меню.
 *
 * В menu-seed.json у каждого товара своя копия добавок и размеров. Справочник собирает
 * копии по категории + ключу (название / id размера) + текущему id и записывает id сразу во все.
 */

import { normalizeIikoId, setIikoId } from "./product-size-sync.js";

export function normalizeName(name) {
  return String(name ?? "").trim().toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ");
}

export function modifierKey(modifier) {
  return normalizeName(modifier.name);
}

export function modifierGroupKey(group) {
  return normalizeName(group.name);
}

/** Размер/объём: тип группы + id опции + название («1 сосиска» ≠ «Стандарт»). */
export function variantKey(group, option) {
  return `${group.kind ?? group.id}:${option.id}:${normalizeName(option.name)}`;
}

/*
 * Обновлено 2026-12-13: справочник делится ПО КАТЕГОРИЯМ, а копии с разными id не склеиваются.
 * В iiko «Курица дополнительно» у шаурмы и у денера — разные позиции, группы «Добавки» тоже разные,
 * «5 шт» у наггетсов и у крыльев — разные размеры. Раньше справочник склеивал их по названию и
 * предлагал «вписать один id» — это сломало бы заказы одной из категорий.
 * Ключ строки: «категория | ключ позиции | текущий id» → сохранение строки меняет только её копии.
 */

/** @param {string} categoryId @param {string} baseKey @param {string|undefined|null} iikoId */
export function directoryKey(categoryId, baseKey, iikoId) {
  return `${categoryId ?? ""}|${baseKey}|${normalizeIikoId(iikoId) ?? ""}`;
}

function addEntry(map, key, init, product, iikoId, hidden) {
  const entry = map.get(key) ?? { key, ...init, products: [], usedIn: 0, hiddenCount: 0, id: normalizeIikoId(iikoId) ?? "" };
  entry.usedIn += 1;
  if (hidden) entry.hiddenCount += 1;
  if (product && !entry.products.some((p) => p.id === product.id)) entry.products.push(product);
  map.set(key, entry);
}

function productRef(product, extra = {}) {
  return {
    id: product.id,
    name: product.name,
    hidden: Boolean(product.hidden),
    ...(normalizeIikoId(product.iikoProductId) ? { iikoProductId: product.iikoProductId } : {}),
    ...extra,
  };
}

function toList(map, idField, categoryOrder) {
  return [...map.values()]
    .map(({ id, hiddenCount, ...entry }) => ({
      ...entry,
      [idField]: id,
      // Все копии — в скрытых товарах или скрытые добавки: на сайте не видны.
      onlyHidden: hiddenCount === entry.usedIn,
    }))
    .sort(
      (a, b) =>
        (categoryOrder.get(a.categoryId) ?? 999) - (categoryOrder.get(b.categoryId) ?? 999) ||
        a.name.localeCompare(b.name, "ru") ||
        a.key.localeCompare(b.key),
    );
}

/**
 * @param {object[]} products
 * @param {object[]} [categories]
 */
export function buildIikoDirectory(products, categories = []) {
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));
  const categoryOrder = new Map(
    [...categories].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)).map((c, i) => [c.id, i]),
  );
  const cat = (product) => ({
    categoryId: product.categoryId ?? "",
    categoryName: categoryName.get(product.categoryId) ?? product.categoryId ?? "",
  });

  const modifiers = new Map();
  const groups = new Map();
  const variants = new Map();
  const dishes = [];

  for (const product of products) {
    const productHidden = Boolean(product.hidden);
    dishes.push({
      key: product.id,
      name: product.name,
      ...cat(product),
      hidden: productHidden,
      iikoProductId: normalizeIikoId(product.iikoProductId) ?? "",
      ...(product.iikoPriceOnModifier ? { priceOnModifier: true } : {}),
      price: product.basePrice ?? product.priceFrom ?? null,
      hasSizes: (product.variantGroups ?? []).some((g) => g.options?.length > 1 || g.kind === "size"),
    });
    for (const group of product.modifierGroups ?? []) {
      addEntry(
        groups,
        directoryKey(product.categoryId, modifierGroupKey(group), group.iikoGroupId),
        { name: group.name, ...cat(product) },
        productRef(product),
        group.iikoGroupId,
        productHidden,
      );
      for (const mod of group.modifiers) {
        addEntry(
          modifiers,
          directoryKey(product.categoryId, modifierKey(mod), mod.iikoProductId),
          { name: mod.name.trim(), groupName: group.name, ...cat(product) },
          productRef(product, { price: mod.price ?? 0 }),
          mod.iikoProductId,
          productHidden || Boolean(mod.hidden),
        );
      }
    }
    for (const group of product.variantGroups ?? []) {
      for (const option of group.options) {
        addEntry(
          variants,
          directoryKey(product.categoryId, variantKey(group, option), option.iikoSizeId),
          { name: option.name, groupName: group.name, ...cat(product) },
          productRef(product, { price: option.price ?? null }),
          option.iikoSizeId,
          productHidden,
        );
      }
    }
  }

  dishes.sort(
    (a, b) =>
      (categoryOrder.get(a.categoryId) ?? 999) - (categoryOrder.get(b.categoryId) ?? 999) ||
      a.name.localeCompare(b.name, "ru"),
  );

  return {
    dishes,
    modifiers: toList(modifiers, "iikoProductId", categoryOrder),
    modifierGroups: toList(groups, "iikoGroupId", categoryOrder),
    variants: toList(variants, "iikoSizeId", categoryOrder),
  };
}

/**
 * Записывает id в копии строки справочника. Ключ, которого нет в патче, не трогаем;
 * пустая строка — удалить id. dishes — id самого блюда по id товара.
 * @param {object[]} products
 * @param {{ dishes?: Record<string,string>, modifiers?: Record<string,string>, modifierGroups?: Record<string,string>, variants?: Record<string,string> }} patch
 */
export function applyIikoDirectory(products, patch) {
  const dishes = patch.dishes ?? {};
  const mods = patch.modifiers ?? {};
  const groups = patch.modifierGroups ?? {};
  const variants = patch.variants ?? {};

  return products.map((product) => {
    const next = setIikoId(product, "iikoProductId", dishes[product.id]);
    return {
      ...next,
      ...(product.modifierGroups
        ? {
            modifierGroups: product.modifierGroups.map((group) => ({
              ...setIikoId(group, "iikoGroupId", groups[directoryKey(product.categoryId, modifierGroupKey(group), group.iikoGroupId)]),
              modifiers: group.modifiers.map((mod) =>
                setIikoId(mod, "iikoProductId", mods[directoryKey(product.categoryId, modifierKey(mod), mod.iikoProductId)]),
              ),
            })),
          }
        : {}),
      ...(product.variantGroups
        ? {
            variantGroups: product.variantGroups.map((group) => ({
              ...group,
              options: group.options.map((option) =>
                setIikoId(option, "iikoSizeId", variants[directoryKey(product.categoryId, variantKey(group, option), option.iikoSizeId)]),
              ),
            })),
          }
        : {}),
    };
  });
}

/** id для новой добавки: берём у уже привязанной добавки с тем же названием. */
export function findKnownModifierIikoId(products, name, categoryId) {
  const key = normalizeName(name);
  // Сначала та же категория: в iiko «Курица дополнительно» у шаурмы и у денера — разные позиции.
  const ordered = categoryId
    ? [...products.filter((p) => p.categoryId === categoryId), ...products.filter((p) => p.categoryId !== categoryId)]
    : products;
  for (const product of ordered) {
    for (const group of product.modifierGroups ?? []) {
      for (const mod of group.modifiers) {
        if (modifierKey(mod) === key && normalizeIikoId(mod.iikoProductId)) return mod.iikoProductId;
      }
    }
  }
  return null;
}

/** id для размера: берём у такого же размера в другом товаре. */
export function findKnownVariantIikoId(products, group, option) {
  const key = variantKey(group, option);
  for (const product of products) {
    for (const otherGroup of product.variantGroups ?? []) {
      for (const other of otherGroup.options) {
        if (variantKey(otherGroup, other) === key && normalizeIikoId(other.iikoSizeId)) return other.iikoSizeId;
      }
    }
  }
  return null;
}
