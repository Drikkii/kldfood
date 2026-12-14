import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  menuSeedDataPath,
  categoryImagesDir,
  productImagesDir,
  modifierImagesDir,
  removableImagesDir,
} from "../paths.js";
import { saveWebpFile } from "./webp-upload.js";
import {
  applyIikoDirectory,
  buildIikoDirectory,
  findKnownModifierIikoId,
  findKnownVariantIikoId,
  modifierGroupKey,
} from "./iiko-directory.js";
import {
  applyProductPatch,
  buildNewProduct,
  normalizeIikoId,
  setIikoId,
  syncProductVariants,
  PLACEHOLDER_PRODUCT_IMAGE,
} from "./product-size-sync.js";

function readStore() {
  const raw = readFileSync(menuSeedDataPath, "utf8");
  return JSON.parse(raw);
}

function writeStore(data) {
  writeFileSync(menuSeedDataPath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

function sortProductsByOrder(products) {
  return [...products].sort((a, b) => {
    if (a.categoryId !== b.categoryId) {
      return a.categoryId.localeCompare(b.categoryId);
    }
    const sortA = a.sort ?? Number.MAX_SAFE_INTEGER;
    const sortB = b.sort ?? Number.MAX_SAFE_INTEGER;
    if (sortA !== sortB) return sortA - sortB;
    return a.id.localeCompare(b.id);
  });
}

export function listMenuCategories() {
  const { categories } = readStore();
  return [...categories].sort((a, b) => a.sort - b.sort);
}

export function listMenuProducts(categoryId) {
  const { products } = readStore();
  const filtered = categoryId ? products.filter((p) => p.categoryId === categoryId) : products;
  return sortProductsByOrder(filtered).map((product) => syncProductVariants(product));
}

export function getMenuCatalog() {
  const store = readStore();
  return {
    categories: listMenuCategories(),
    products: sortProductsByOrder(store.products).map((product) => syncProductVariants(product)),
  };
}

export function getMenuCategory(id) {
  return listMenuCategories().find((c) => c.id === id) ?? null;
}

export function getMenuProduct(id) {
  const { products } = readStore();
  const product = products.find((p) => p.id === id);
  return product ? syncProductVariants(product) : null;
}

export function createMenuCategory(input) {
  const store = readStore();
  const maxSort = store.categories.reduce((max, c) => Math.max(max, c.sort ?? 0), 0);
  const category = {
    id: `cat-${randomUUID().slice(0, 8)}`,
    name: input.name?.trim() || "Новая категория",
    sort: maxSort + 1,
    imageUrl: null,
  };
  store.categories.push(category);
  writeStore(store);
  return category;
}

export function updateMenuCategory(id, patch) {
  const store = readStore();
  const index = store.categories.findIndex((c) => c.id === id);
  if (index < 0) return null;

  const current = store.categories[index];
  const next = {
    ...current,
    ...(patch.name !== undefined ? { name: String(patch.name).trim() || current.name } : {}),
    ...(patch.sort !== undefined ? { sort: Number(patch.sort) } : {}),
    ...(patch.imageUrl !== undefined ? { imageUrl: patch.imageUrl } : {}),
    ...(patch.subcategories !== undefined ? { subcategories: normalizeSubcategories(patch.subcategories) } : {}),
  };
  if (next.subcategories && next.subcategories.length === 0) delete next.subcategories;

  store.categories[index] = next;
  writeStore(store);
  return next;
}

/**
 * Подкатегории внутри категории (например, «Горячие» / «Холодные» напитки).
 * Порядок в массиве = порядок на сайте; пустые названия отбрасываются.
 * @param {unknown} list
 * @returns {{ id: string, name: string, sort: number }[]}
 */
function normalizeSubcategories(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const row of list) {
    const name = String(row?.name ?? "").trim();
    if (!name) continue;
    let id = String(row?.id ?? "").trim();
    if (!id || seen.has(id)) id = `sub-${randomUUID().slice(0, 8)}`;
    seen.add(id);
    out.push({ id, name, sort: out.length + 1 });
  }
  return out;
}

export function deleteMenuCategory(id) {
  const store = readStore();
  const hasProducts = store.products.some((p) => p.categoryId === id);
  if (hasProducts) {
    return { error: "category_has_products" };
  }

  const index = store.categories.findIndex((c) => c.id === id);
  if (index < 0) return { error: "category_not_found" };

  const [removed] = store.categories.splice(index, 1);
  writeStore(store);
  return { category: removed };
}

/**
 * Подставляет уже известные id iiko в добавки/размеры/группы товара, у которых
 * id ещё нет (новый товар, новый размер, новая добавка) — по справочнику.
 * @param {object} product
 * @param {object[]} allProducts
 */
function fillKnownIikoIds(product, allProducts) {
  // Своя категория — первой: у шаурмы и денера в iiko разные группы добавок и сами добавки.
  const rest = allProducts.filter((p) => p.id !== product.id);
  const others = [
    ...rest.filter((p) => p.categoryId === product.categoryId),
    ...rest.filter((p) => p.categoryId !== product.categoryId),
  ];
  return {
    ...product,
    ...(product.modifierGroups
      ? {
          modifierGroups: product.modifierGroups.map((group) => {
            const known = group.iikoGroupId
              ? null
              : others
                  .flatMap((p) => p.modifierGroups ?? [])
                  .find((g) => g.iikoGroupId && modifierGroupKey(g) === modifierGroupKey(group))?.iikoGroupId;
            return {
              ...group,
              ...(known ? { iikoGroupId: known } : {}),
              modifiers: group.modifiers.map((mod) => {
                if (mod.iikoProductId) return mod;
                const id = findKnownModifierIikoId(others, mod.name, product.categoryId);
                return id ? { ...mod, iikoProductId: id } : mod;
              }),
            };
          }),
        }
      : {}),
    ...(product.variantGroups
      ? {
          variantGroups: product.variantGroups.map((group) => ({
            ...group,
            options: group.options.map((option) => {
              if (option.iikoSizeId) return option;
              const id = findKnownVariantIikoId(others, group, option);
              return id ? { ...option, iikoSizeId: id } : option;
            }),
          })),
        }
      : {}),
  };
}

export function getIikoDirectory() {
  const store = readStore();
  return buildIikoDirectory(store.products, store.categories);
}

/** id строки справочника (категория + позиция) — записывается во все её карточки сразу. */
export function updateIikoDirectory(patch) {
  const store = readStore();
  store.products = applyIikoDirectory(store.products, patch ?? {});
  writeStore(store);
  return buildIikoDirectory(store.products, store.categories);
}

export function updateMenuProduct(id, patch) {
  const store = readStore();
  const index = store.products.findIndex((p) => p.id === id);
  if (index < 0) return null;

  const current = store.products[index];
  const next = fillKnownIikoIds(applyProductPatch(current, patch), store.products);

  store.products[index] = next;
  writeStore(store);
  return next;
}

/**
 * @param {string} id
 * @returns {{ product: object } | { error: "product_not_found" }}
 */
export function deleteMenuProduct(id) {
  const store = readStore();
  const index = store.products.findIndex((p) => p.id === id);
  if (index < 0) return { error: "product_not_found" };

  const [removed] = store.products.splice(index, 1);
  writeStore(store);
  return { product: removed };
}

export function createMenuProduct(input) {
  const categoryId = String(input.categoryId ?? "").trim();
  if (!categoryId || !getMenuCategory(categoryId)) {
    return { error: "category_not_found" };
  }

  const store = readStore();
  const categoryProducts = store.products.filter((p) => p.categoryId === categoryId);
  const maxSort = categoryProducts.reduce((max, p) => Math.max(max, p.sort ?? 0), -1);

  const product = {
    ...buildNewProduct({
      id: `prod-${randomUUID().slice(0, 8)}`,
      categoryId,
      name: input.name,
      description: input.description,
      weightGrams: input.weightGrams,
      pieceCount: input.pieceCount,
      quantityUnit: input.quantityUnit,
      price: input.price ?? input.priceFrom ?? input.basePrice,
      iikoProductId: input.iikoProductId,
    }),
    sort: maxSort + 1,
  };
  const productWithIds = fillKnownIikoIds(product, store.products);

  store.products.push(productWithIds);
  writeStore(store);
  return { product: productWithIds };
}

/**
 * @param {{ categoryId: string, buffer: Buffer }} input
 */
export async function saveCategoryImage({ categoryId, buffer }) {
  const fileName = `${categoryId}.webp`;
  const absolutePath = join(categoryImagesDir, fileName);
  // Версия в query — иначе браузер отдаёт старую картинку из кэша по тому же URL при замене.
  const relativePath = `images/categories/${fileName}?v=${Date.now()}`;

  await saveWebpFile({ buffer, absolutePath });
  const category = updateMenuCategory(categoryId, { imageUrl: relativePath });
  if (!category) return null;
  return { category, imageUrl: relativePath };
}

/**
 * @param {{ productId: string, buffer: Buffer }} input
 */
export async function saveProductImage({ productId, buffer }) {
  const fileName = `${productId}.webp`;
  const absolutePath = join(productImagesDir, fileName);
  // Версия в query — иначе браузер отдаёт старую картинку из кэша по тому же URL при замене.
  const relativePath = `images/products/${fileName}?v=${Date.now()}`;

  await saveWebpFile({ buffer, absolutePath });
  const product = updateMenuProduct(productId, { imageUrl: relativePath });
  if (!product) return null;
  return { product, imageUrl: relativePath };
}

/**
 * @param {string} categoryId
 * @param {string[]} orderedIds — id товаров категории в новом порядке
 * @returns {object[] | null}
 */
export function reorderMenuProducts(categoryId, orderedIds) {
  if (!categoryId || !Array.isArray(orderedIds) || orderedIds.length === 0) return null;

  const store = readStore();
  const categoryProducts = store.products.filter((p) => p.categoryId === categoryId);
  if (orderedIds.length !== categoryProducts.length) return null;

  const byId = new Map(categoryProducts.map((p) => [p.id, p]));
  const seen = new Set();

  for (const id of orderedIds) {
    if (typeof id !== "string" || seen.has(id) || !byId.has(id)) return null;
    seen.add(id);
  }

  orderedIds.forEach((id, index) => {
    const product = store.products.find((p) => p.id === id);
    if (product) product.sort = index;
  });

  writeStore(store);
  return listMenuProducts(categoryId);
}

/**
 * Добавки хранятся одной неявной группой "extras" на товар — это то, что
 * getExtrasModifierGroup (menu-pricing.ts) читает как modifierGroups[0].
 * Отдельного UI для групп нет: есть добавки или их нет, группа создаётся
 * при первой добавке и удаляется, когда добавок не остаётся.
 */
const EXTRAS_GROUP_ID = "extras";

/**
 * Как applyQuantityFields для товара (product-size-sync.js) — г/мл/шт
 * взаимоисключающие: если задан pieceCount, weightGrams сбрасывается, и
 * наоборот. quantityUnit "pcs" держится только вместе с pieceCount.
 * @param {object} base
 * @param {object} input — { pieceCount?, weightGrams?, quantityUnit? }
 */
function applyModifierQuantity(base, input) {
  const pieceCount = Math.max(0, Number(input.pieceCount) || 0);
  const weightGrams = Math.max(0, Number(input.weightGrams) || 0);
  const next = { ...base };

  if (pieceCount > 0) {
    next.pieceCount = Math.round(pieceCount);
    next.quantityUnit = "pcs";
    delete next.weightGrams;
  } else if (weightGrams > 0) {
    next.weightGrams = weightGrams;
    next.quantityUnit = input.quantityUnit === "ml" ? "ml" : "g";
    delete next.pieceCount;
  } else {
    delete next.weightGrams;
    delete next.pieceCount;
    delete next.quantityUnit;
  }

  return next;
}

function buildModifierFromInput(input) {
  return applyModifierQuantity(
    {
      id: `mod-${randomUUID().slice(0, 8)}`,
      name: String(input.name ?? "").trim() || "Новая добавка",
      description: input.description != null ? String(input.description).trim() : "",
      price: Math.max(0, Number(input.price) || 0),
      imageUrl: input.imageUrl ?? PLACEHOLDER_PRODUCT_IMAGE,
      ...(normalizeIikoId(input.iikoProductId) ? { iikoProductId: normalizeIikoId(input.iikoProductId) } : {}),
    },
    input,
  );
}

/**
 * @param {string} productId
 * @param {object} input — { name, description?, price, weightGrams?, pieceCount?, quantityUnit? }
 */
export function createProductModifier(productId, input) {
  const store = readStore();
  const index = store.products.findIndex((p) => p.id === productId);
  if (index < 0) return null;

  const product = store.products[index];
  const groups = product.modifierGroups ? [...product.modifierGroups] : [];
  let groupIndex = groups.findIndex((g) => g.id === EXTRAS_GROUP_ID);
  if (groupIndex < 0) {
    groups.push({ id: EXTRAS_GROUP_ID, name: "Добавки", minPick: 0, maxPick: 20, modifiers: [] });
    groupIndex = groups.length - 1;
  }

  const built = buildModifierFromInput(input);
  // Такая добавка уже привязана к iiko в другой карточке — берём её id.
  const knownId = built.iikoProductId ? null : findKnownModifierIikoId(store.products, built.name, product.categoryId);
  const modifier = knownId ? { ...built, iikoProductId: knownId } : built;
  const group = groups[groupIndex];
  groups[groupIndex] = { ...group, modifiers: [...group.modifiers, modifier] };

  const nextProduct = { ...product, modifierGroups: groups };
  store.products[index] = nextProduct;
  writeStore(store);
  return { product: nextProduct, modifier };
}

/**
 * @param {string} productId
 * @param {string} modifierId
 * @param {object} patch — { name?, description?, price?, weightGrams?, pieceCount?, quantityUnit?, imageUrl? }
 */
export function updateProductModifier(productId, modifierId, patch) {
  const store = readStore();
  const index = store.products.findIndex((p) => p.id === productId);
  if (index < 0) return null;

  const product = store.products[index];
  const groups = product.modifierGroups ? [...product.modifierGroups] : [];
  const groupIndex = groups.findIndex((g) => g.id === EXTRAS_GROUP_ID);
  if (groupIndex < 0) return null;

  const group = groups[groupIndex];
  const modIndex = group.modifiers.findIndex((m) => m.id === modifierId);
  if (modIndex < 0) return null;

  const current = group.modifiers[modIndex];
  let next = {
    ...current,
    ...(patch.name !== undefined ? { name: String(patch.name).trim() || current.name } : {}),
    ...(patch.description !== undefined ? { description: String(patch.description).trim() } : {}),
    ...(patch.price !== undefined ? { price: Math.max(0, Number(patch.price) || 0) } : {}),
    ...(patch.imageUrl !== undefined ? { imageUrl: patch.imageUrl } : {}),
    ...(patch.hidden !== undefined ? { hidden: Boolean(patch.hidden) } : {}),
  };
  next = setIikoId(next, "iikoProductId", patch.iikoProductId);

  if (
    patch.weightGrams !== undefined ||
    patch.pieceCount !== undefined ||
    patch.quantityUnit !== undefined
  ) {
    next = applyModifierQuantity(next, {
      weightGrams: patch.weightGrams ?? current.weightGrams,
      pieceCount: patch.pieceCount ?? current.pieceCount,
      quantityUnit: patch.quantityUnit ?? current.quantityUnit,
    });
  }

  const nextModifiers = [...group.modifiers];
  nextModifiers[modIndex] = next;
  groups[groupIndex] = { ...group, modifiers: nextModifiers };

  const nextProduct = { ...product, modifierGroups: groups };
  store.products[index] = nextProduct;
  writeStore(store);
  return { product: nextProduct, modifier: next };
}

/**
 * @param {string} productId
 * @param {string[]} orderedIds — id добавок в новом порядке
 */
export function reorderProductModifiers(productId, orderedIds) {
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) return null;

  const store = readStore();
  const index = store.products.findIndex((p) => p.id === productId);
  if (index < 0) return null;

  const product = store.products[index];
  const groups = product.modifierGroups ? [...product.modifierGroups] : [];
  const groupIndex = groups.findIndex((g) => g.id === EXTRAS_GROUP_ID);
  if (groupIndex < 0) return null;

  const group = groups[groupIndex];
  const byId = new Map(group.modifiers.map((m) => [m.id, m]));
  if (orderedIds.length !== byId.size) return null;

  const reordered = [];
  const seen = new Set();
  for (const id of orderedIds) {
    if (typeof id !== "string" || seen.has(id) || !byId.has(id)) return null;
    seen.add(id);
    reordered.push(byId.get(id));
  }

  groups[groupIndex] = { ...group, modifiers: reordered };
  const nextProduct = { ...product, modifierGroups: groups };
  store.products[index] = nextProduct;
  writeStore(store);
  return { product: nextProduct };
}

/**
 * @param {string} productId
 * @param {string} modifierId
 */
export function deleteProductModifier(productId, modifierId) {
  const store = readStore();
  const index = store.products.findIndex((p) => p.id === productId);
  if (index < 0) return null;

  const product = store.products[index];
  const groups = product.modifierGroups ? [...product.modifierGroups] : [];
  const groupIndex = groups.findIndex((g) => g.id === EXTRAS_GROUP_ID);
  if (groupIndex < 0) return null;

  const group = groups[groupIndex];
  const nextModifiers = group.modifiers.filter((m) => m.id !== modifierId);
  if (nextModifiers.length === group.modifiers.length) return null;

  // Добавок не осталось — убираем саму группу, а не оставляем пустую.
  const nextGroups =
    nextModifiers.length === 0
      ? groups.filter((g) => g.id !== EXTRAS_GROUP_ID)
      : groups.map((g, i) => (i === groupIndex ? { ...g, modifiers: nextModifiers } : g));

  const nextProduct = { ...product };
  if (nextGroups.length > 0) nextProduct.modifierGroups = nextGroups;
  else delete nextProduct.modifierGroups;

  store.products[index] = nextProduct;
  writeStore(store);
  return { product: nextProduct };
}

/**
 * @param {{ productId: string, modifierId: string, buffer: Buffer }} input
 */
export async function saveModifierImage({ productId, modifierId, buffer }) {
  const fileName = `${modifierId}.webp`;
  const absolutePath = join(modifierImagesDir, fileName);
  // Версия в query — иначе браузер отдаёт старую картинку из кэша по тому же URL при замене.
  const relativePath = `images/modifiers/${fileName}?v=${Date.now()}`;

  await saveWebpFile({ buffer, absolutePath });
  const result = updateProductModifier(productId, modifierId, { imageUrl: relativePath });
  if (!result) return null;
  return { product: result.product, modifier: result.modifier, imageUrl: relativePath };
}

/**
 * Убираемые ингредиенты («без лука» и т.п.) — только название, без
 * цены/веса/фото, в отличие от добавок. Хранятся прямо в
 * product.removableIngredients (без обёртки-группы — она тут не нужна).
 * @param {string} productId
 * @param {object} input — { name }
 */
export function createProductRemovable(productId, input) {
  const store = readStore();
  const index = store.products.findIndex((p) => p.id === productId);
  if (index < 0) return null;

  const product = store.products[index];
  const list = product.removableIngredients ? [...product.removableIngredients] : [];
  const item = {
    id: `rem-${randomUUID().slice(0, 8)}`,
    name: String(input.name ?? "").trim() || "Ингредиент",
    imageUrl: input.imageUrl ?? PLACEHOLDER_PRODUCT_IMAGE,
  };
  list.push(item);

  const nextProduct = { ...product, removableIngredients: list };
  store.products[index] = nextProduct;
  writeStore(store);
  return { product: nextProduct, item };
}

/**
 * @param {string} productId
 * @param {string} itemId
 * @param {object} patch — { name?, hidden?, imageUrl? }
 */
export function updateProductRemovable(productId, itemId, patch) {
  const store = readStore();
  const index = store.products.findIndex((p) => p.id === productId);
  if (index < 0) return null;

  const product = store.products[index];
  const list = product.removableIngredients ?? [];
  const itemIndex = list.findIndex((i) => i.id === itemId);
  if (itemIndex < 0) return null;

  const current = list[itemIndex];
  const next = {
    ...current,
    ...(patch.name !== undefined ? { name: String(patch.name).trim() || current.name } : {}),
    ...(patch.hidden !== undefined ? { hidden: Boolean(patch.hidden) } : {}),
    ...(patch.imageUrl !== undefined ? { imageUrl: patch.imageUrl } : {}),
  };

  const nextList = [...list];
  nextList[itemIndex] = next;

  const nextProduct = { ...product, removableIngredients: nextList };
  store.products[index] = nextProduct;
  writeStore(store);
  return { product: nextProduct, item: next };
}

/**
 * @param {string} productId
 * @param {string[]} orderedIds — id убираемых ингредиентов в новом порядке
 */
export function reorderProductRemovables(productId, orderedIds) {
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) return null;

  const store = readStore();
  const index = store.products.findIndex((p) => p.id === productId);
  if (index < 0) return null;

  const product = store.products[index];
  const list = product.removableIngredients ?? [];
  const byId = new Map(list.map((i) => [i.id, i]));
  if (orderedIds.length !== byId.size) return null;

  const reordered = [];
  const seen = new Set();
  for (const id of orderedIds) {
    if (typeof id !== "string" || seen.has(id) || !byId.has(id)) return null;
    seen.add(id);
    reordered.push(byId.get(id));
  }

  const nextProduct = { ...product, removableIngredients: reordered };
  store.products[index] = nextProduct;
  writeStore(store);
  return { product: nextProduct };
}

/**
 * @param {string} productId
 * @param {string} itemId
 */
export function deleteProductRemovable(productId, itemId) {
  const store = readStore();
  const index = store.products.findIndex((p) => p.id === productId);
  if (index < 0) return null;

  const product = store.products[index];
  const list = product.removableIngredients ?? [];
  const nextList = list.filter((i) => i.id !== itemId);
  if (nextList.length === list.length) return null;

  const nextProduct = { ...product };
  if (nextList.length > 0) nextProduct.removableIngredients = nextList;
  else delete nextProduct.removableIngredients;

  store.products[index] = nextProduct;
  writeStore(store);
  return { product: nextProduct };
}

/**
 * @param {{ productId: string, itemId: string, buffer: Buffer }} input
 */
export async function saveRemovableImage({ productId, itemId, buffer }) {
  const fileName = `${itemId}.webp`;
  const absolutePath = join(removableImagesDir, fileName);
  // Версия в query — иначе браузер отдаёт старую картинку из кэша по тому же URL при замене.
  const relativePath = `images/removables/${fileName}?v=${Date.now()}`;

  await saveWebpFile({ buffer, absolutePath });
  const result = updateProductRemovable(productId, itemId, { imageUrl: relativePath });
  if (!result) return null;
  return { product: result.product, item: result.item, imageUrl: relativePath };
}
