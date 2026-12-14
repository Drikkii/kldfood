import { randomUUID } from "node:crypto";

const SIZE_CATEGORY_IDS = new Set(["cat-shawarma", "cat-doner", "cat-lavash-dogs"]);

function isSizeVariantGroup(group) {
  return group?.kind === "size" || group?.id === "size";
}

function isVolumeVariantGroup(group) {
  return group?.kind === "volume" || group?.id === "volume";
}

function isDonerCategory(categoryId) {
  return categoryId === "cat-doner";
}

function isLavashDogCategory(categoryId) {
  return categoryId === "cat-lavash-dogs";
}

function optionWeight(baseWeightGrams, offset = 0) {
  if (baseWeightGrams == null) return {};
  return {
    weightGrams: baseWeightGrams + offset,
    weightDelta: offset,
  };
}

function buildSizeVariantGroup({ basePrice, baseWeightGrams, includeMega = true }) {
  const priceStep = 30;
  const weightStep = 30;

  const options = [
    {
      id: "mini",
      name: "Мини",
      iconKey: "mini",
      price: basePrice,
      ...optionWeight(baseWeightGrams, 0),
      priceDelta: 0,
    },
    {
      id: "standard",
      name: "Стандарт",
      iconKey: "standard",
      price: basePrice + priceStep,
      ...optionWeight(baseWeightGrams, weightStep),
      priceDelta: priceStep,
      isDefault: true,
    },
  ];

  if (includeMega) {
    options.push({
      id: "mega",
      name: "Мега",
      iconKey: "mega",
      price: basePrice + priceStep * 2,
      ...optionWeight(baseWeightGrams, weightStep * 2),
      priceDelta: priceStep * 2,
    });
  }

  return {
    id: "size",
    name: "Размер",
    kind: "size",
    required: true,
    options,
  };
}

function buildLavashSizeGroup(basePrice, baseWeightGrams) {
  const priceStep = 30;
  const weightStep = 30;

  return {
    id: "size",
    name: "Размер",
    kind: "size",
    required: true,
    options: [
      {
        id: "standard",
        name: "1 сосиска",
        iconKey: "standard",
        price: basePrice,
        ...optionWeight(baseWeightGrams, 0),
        priceDelta: 0,
        isDefault: true,
      },
      {
        id: "mega",
        name: "2 сосиски",
        iconKey: "mega",
        price: basePrice + priceStep,
        ...optionWeight(baseWeightGrams, weightStep),
        priceDelta: priceStep,
      },
    ],
  };
}

function applyQuantityFields(product, patch) {
  const next = { ...product };

  if (patch.pieceCount !== undefined) {
    if (patch.pieceCount == null || patch.pieceCount <= 0) {
      delete next.pieceCount;
    } else {
      next.pieceCount = Math.round(Number(patch.pieceCount));
    }
  }

  if (patch.weightGrams !== undefined) {
    const weight = Math.max(0, Number(patch.weightGrams) || 0);
    if (weight > 0) next.weightGrams = weight;
    else delete next.weightGrams;
  }

  if (patch.quantityUnit !== undefined) {
    if (!patch.quantityUnit) delete next.quantityUnit;
    else next.quantityUnit = patch.quantityUnit;
  }

  if (patch.pieceCount !== undefined && patch.pieceCount > 0) {
    delete next.weightGrams;
    next.quantityUnit = "pcs";
  }

  if (patch.weightGrams !== undefined && patch.weightGrams > 0) {
    delete next.pieceCount;
  }

  return next;
}

/**
 * Пересобирает цены объёмов (0,3 л / 0,5 л) из базовой цены товара.
 * @param {object} product
 */
export function syncProductVolumeVariants(product) {
  const basePrice = product.priceFrom ?? product.basePrice;
  if (basePrice == null) return product;

  const groups = product.variantGroups ?? [];
  const volumeIndex = groups.findIndex(isVolumeVariantGroup);
  if (volumeIndex < 0) return product;

  const volumeGroup = groups[volumeIndex];
  const defaultOption =
    volumeGroup.options.find((option) => option.isDefault) ?? volumeGroup.options[0];
  const anchorPrice = defaultOption?.price ?? basePrice;

  const options = volumeGroup.options.map((option) => ({
    ...option,
    price: basePrice + ((option.price ?? anchorPrice) - anchorPrice),
  }));

  const nextGroups = [...groups];
  nextGroups[volumeIndex] = { ...volumeGroup, options };

  return {
    ...product,
    priceFrom: basePrice,
    basePrice,
    variantGroups: nextGroups,
  };
}

export function syncProductVariants(product) {
  return syncProductVolumeVariants(syncProductSizeVariants(product));
}

/**
 * Пересобирает группу размеров из базовой цены и минимальной грамовки.
 * @param {object} product
 */
export function syncProductSizeVariants(product) {
  // Ручные размеры (задал админ через "Размеры" в карточке товара) — цены и
  // грамовку/штуки каждого размера больше не пересчитываем автоматически,
  // используем как есть.
  if (product.customSizeVariants) {
    return product;
  }

  if (!SIZE_CATEGORY_IDS.has(product.categoryId)) {
    return product;
  }

  const basePrice = product.priceFrom ?? product.basePrice;
  if (basePrice == null) {
    return product;
  }

  const baseWeightGrams = product.weightGrams ?? null;
  const sizeGroup = isLavashDogCategory(product.categoryId)
    ? buildLavashSizeGroup(basePrice, baseWeightGrams)
    : buildSizeVariantGroup({
        basePrice,
        baseWeightGrams,
        includeMega: !isDonerCategory(product.categoryId),
      });

  const otherGroups = (product.variantGroups ?? []).filter((group) => !isSizeVariantGroup(group));

  // Группа размеров пересобирается при каждом сохранении — id кассы iiko,
  // заданные админом для размеров, переносим со старых опций по id размера.
  const previousSizeGroup = (product.variantGroups ?? []).find(isSizeVariantGroup);
  sizeGroup.options = sizeGroup.options.map((option) => ({
    ...option,
    ...pickIikoOptionIds(previousSizeGroup?.options.find((old) => old.id === option.id)),
  }));

  return {
    ...product,
    priceFrom: basePrice,
    basePrice,
    variantGroups: [...otherGroups, sizeGroup],
  };
}

/** Пустая строка/null из формы админки → поле удаляется. */
export function normalizeIikoId(value) {
  const trimmed = String(value ?? "").trim();
  return trimmed || null;
}

function pickIikoOptionIds(source) {
  const ids = {};
  const sizeId = normalizeIikoId(source?.iikoSizeId);
  const productId = normalizeIikoId(source?.iikoProductId);
  if (sizeId) ids.iikoSizeId = sizeId;
  if (productId) ids.iikoProductId = productId;
  return ids;
}

/**
 * Записывает id iiko из патча в объект: undefined — не трогать, пусто — удалить.
 * @param {object} target
 * @param {string} key
 * @param {unknown} value
 */
export function setIikoId(target, key, value) {
  if (value === undefined) return target;
  const next = { ...target };
  const normalized = normalizeIikoId(value);
  if (normalized) next[key] = normalized;
  else delete next[key];
  return next;
}

/**
 * Собирает опции размера из строк, присланных из админки ("Размеры" в
 * карточке товара) — каждая строка задаёт СВОЮ цену и грамовку/объём/штуки,
 * без привязки к какому-либо базовому тарифу или фиксированному шагу.
 * @param {Array<{id?:string,name?:string,price?:number|string,weightGrams?:number|string,pieceCount?:number|string,quantityUnit?:string,isDefault?:boolean,iconKey?:string}>} rows
 */
function buildManualSizeOptions(rows) {
  const options = rows
    .filter((row) => row && String(row.name ?? "").trim())
    .map((row) => {
      const pieceCount = Math.max(0, Number(row.pieceCount) || 0);
      const weightGrams = Math.max(0, Number(row.weightGrams) || 0);
      const option = {
        id: row.id && String(row.id).trim() ? String(row.id).trim() : `opt-${randomUUID().slice(0, 8)}`,
        name: String(row.name).trim(),
        price: Math.max(0, Number(row.price) || 0),
      };
      if (pieceCount > 0) {
        option.pieceCount = Math.round(pieceCount);
        option.quantityUnit = "pcs";
      } else if (weightGrams > 0) {
        option.weightGrams = weightGrams;
        option.quantityUnit = row.quantityUnit === "ml" ? "ml" : "g";
      }
      if (row.iconKey) option.iconKey = row.iconKey;
      if (row.isDefault) option.isDefault = true;
      return { ...option, ...pickIikoOptionIds(row) };
    });

  if (options.length > 0 && !options.some((o) => o.isDefault)) {
    options[Math.floor(options.length / 2)].isDefault = true;
  }

  return options;
}

/**
 * @param {object} product
 * @param {object} patch
 */
export function applyProductPatch(product, patch) {
  let next = {
    ...product,
    ...(patch.name !== undefined ? { name: String(patch.name).trim() || product.name } : {}),
    ...(patch.description !== undefined ? { description: String(patch.description).trim() } : {}),
    ...(patch.priceFrom !== undefined ? { priceFrom: Number(patch.priceFrom) } : {}),
    ...(patch.basePrice !== undefined ? { basePrice: Number(patch.basePrice) } : {}),
    ...(patch.imageUrl !== undefined ? { imageUrl: patch.imageUrl } : {}),
    ...(patch.hidden !== undefined ? { hidden: Boolean(patch.hidden) } : {}),
  };
  // Подкатегория (id из category.subcategories); пусто — убрать.
  if (patch.subcategoryId !== undefined) {
    const sub = String(patch.subcategoryId ?? "").trim();
    if (sub) next.subcategoryId = sub;
    else delete next.subcategoryId;
  }
  next = setIikoId(next, "iikoProductId", patch.iikoProductId);

  // id группы допов в iiko (productGroupId) — у товара одна группа «Добавки».
  if (patch.iikoModifierGroupId !== undefined && next.modifierGroups?.length) {
    next.modifierGroups = next.modifierGroups.map((group) =>
      group.id === "extras" ? setIikoId(group, "iikoGroupId", patch.iikoModifierGroupId) : group,
    );
  }

  if (
    patch.weightGrams !== undefined ||
    patch.pieceCount !== undefined ||
    patch.quantityUnit !== undefined
  ) {
    next = applyQuantityFields(next, patch);
  }

  if (patch.priceFrom !== undefined) {
    next.basePrice = Number(patch.priceFrom);
  }

  // Ручные размеры — админ сам задал цену и грамовку/объём/штуки на каждый
  // размер (мини/стандарт/мега или свои), больше не пересчитываем от
  // basePrice с фиксированным шагом (см. syncProductSizeVariants).
  if (Array.isArray(patch.sizeVariants)) {
    // Поле iiko не прислали вовсе (undefined) — оставляем прежнее значение по id размера.
    const previousOptions = (next.variantGroups ?? []).find(isSizeVariantGroup)?.options ?? [];
    const rows = patch.sizeVariants.map((row) => {
      const previous = previousOptions.find((old) => old.id === row?.id);
      return {
        ...row,
        iikoSizeId: row?.iikoSizeId !== undefined ? row.iikoSizeId : previous?.iikoSizeId,
        iikoProductId: row?.iikoProductId !== undefined ? row.iikoProductId : previous?.iikoProductId,
      };
    });
    const options = buildManualSizeOptions(rows);
    const otherGroups = (next.variantGroups ?? []).filter((group) => !isSizeVariantGroup(group));
    next.customSizeVariants = true;
    next.variantGroups =
      options.length > 0
        ? [...otherGroups, { id: "size", name: "Размер", kind: "size", required: true, options }]
        : otherGroups;
  }

  // id iiko для размеров/объёмов без перевода товара в ручной режим цен:
  // { [optionId]: { iikoSizeId?, iikoProductId? } }.
  if (patch.variantIikoIds && typeof patch.variantIikoIds === "object") {
    next.variantGroups = (next.variantGroups ?? []).map((group) => ({
      ...group,
      options: group.options.map((option) => {
        const ids = patch.variantIikoIds[option.id];
        if (!ids) return option;
        return setIikoId(setIikoId(option, "iikoSizeId", ids.iikoSizeId), "iikoProductId", ids.iikoProductId);
      }),
    }));
  }

  // Сброс на авто-режим — снова считать размеры от basePrice с шагом 30₽/30г.
  if (patch.sizeVariantsAuto === true) {
    delete next.customSizeVariants;
  }

  return syncProductVariants(next);
}

// Заглушка для новых товаров без загруженного фото — тот же общий
// плейсхолдер, что уже используется у соусов/напитков/картофеля и т.п.
// Без неё карточка на витрине показывала бы пустой серый квадрат, пока
// админ не выберет реальное фото.
export const PLACEHOLDER_PRODUCT_IMAGE = "images/products/lavashdog-sausage.webp?v=1788463297232";

/**
 * @param {object} input
 */
export function buildNewProduct(input) {
  const price = Math.max(0, Number(input.price ?? input.priceFrom ?? input.basePrice) || 0);
  const pieceCount = Math.max(0, Number(input.pieceCount) || 0);
  const weightGrams = Math.max(0, Number(input.weightGrams) || 0);
  const quantityUnit =
    input.quantityUnit ?? (pieceCount > 0 ? "pcs" : weightGrams > 0 ? "g" : undefined);

  const product = applyQuantityFields(
    {
      id: input.id,
      categoryId: input.categoryId,
      name: input.name?.trim() || "Новый товар",
      description: input.description?.trim() ?? "",
      ...(price > 0 ? { priceFrom: price, basePrice: price } : {}),
      imageUrl: input.imageUrl ?? PLACEHOLDER_PRODUCT_IMAGE,
      ...(normalizeIikoId(input.iikoProductId) ? { iikoProductId: normalizeIikoId(input.iikoProductId) } : {}),
    },
    {
      ...(pieceCount > 0 ? { pieceCount, quantityUnit: "pcs" } : {}),
      ...(weightGrams > 0 ? { weightGrams, quantityUnit: quantityUnit === "ml" ? "ml" : "g" } : {}),
    },
  );

  return syncProductVariants(product);
}
