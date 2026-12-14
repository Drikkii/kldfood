import { PRODUCT_EXTRAS_MODIFIER_GROUP } from "../data/product-extras";
import type { MenuProduct, SizeIconKey, VariantGroup, VariantOption } from "../types/catalog";

export type ProductSelection = { groupId: string; optionId: string };

const SIZE_ICON_BY_OPTION_ID: Record<string, SizeIconKey> = {
  mini: "mini",
  standard: "standard",
  mega: "mega",
};

export function isSizeVariantGroup(group: VariantGroup): boolean {
  return group.kind === "size" || group.id === "size";
}

export function isSauceVariantGroup(group: VariantGroup): boolean {
  return group.kind === "sauce" || group.id === "sauce";
}

export function isVolumeVariantGroup(group: VariantGroup): boolean {
  return group.kind === "volume" || group.id === "volume";
}

export function isPrimaryVariantGroup(group: VariantGroup): boolean {
  return isSizeVariantGroup(group) || isVolumeVariantGroup(group);
}

const SIZE_CATEGORY_IDS = new Set(["cat-shawarma", "cat-doner", "cat-lavash-dogs"]);
const SHAWARMA_CATEGORY_ID = "cat-shawarma";
const DONER_CATEGORY_ID = "cat-doner";
const LAVASH_DOGS_CATEGORY_ID = "cat-lavash-dogs";
const SAUCE_PRICE_STEP_RUB = 30;

export function isShawarmaProduct(product: MenuProduct): boolean {
  return product.categoryId === SHAWARMA_CATEGORY_ID;
}

export function isDonerProduct(product: MenuProduct): boolean {
  return product.categoryId === DONER_CATEGORY_ID;
}

export function isLavashDogProduct(product: MenuProduct): boolean {
  return product.categoryId === LAVASH_DOGS_CATEGORY_ID;
}

export function productUsesOptionsModal(product: MenuProduct): boolean {
  return isShawarmaProduct(product) || isDonerProduct(product);
}

export function productCategoryLabel(product: MenuProduct): string | null {
  if (isShawarmaProduct(product)) return "Шаурма";
  if (isDonerProduct(product)) return "Дёнер";
  if (isLavashDogProduct(product)) return "Лаваш-дог";
  return null;
}

export function isSizeCategoryProduct(product: MenuProduct): boolean {
  return SIZE_CATEGORY_IDS.has(product.categoryId);
}

function trimSizeGroupForCategory(group: VariantGroup, product: MenuProduct): VariantGroup {
  if (!isSizeVariantGroup(group)) return group;
  let options = group.options;
  // Раньше у денера «мега» вырезалась (было мини/стандарт). По реальному меню (2026-11-26)
  // у денера стандарт и мега — какие размеры показывать, решают данные, а не витрина.
  if (isLavashDogProduct(product)) {
    options = normalizeLavashSizeOptions(options);
  }
  return { ...group, kind: "size" as const, options };
}

function normalizeLavashSizeOptions(options: VariantOption[]): VariantOption[] {
  const hasStandardMega = options.some((o) => o.id === "standard" || o.id === "mega");
  if (!hasStandardMega) {
    const one = options.find((o) => o.id === "mini");
    const two = options.find((o) => o.id === "standard");
    if (one || two) {
      const normalized: VariantOption[] = [];
      if (one) {
        normalized.push({
          ...one,
          id: "standard",
          name: "1 сосиска",
          iconKey: "standard",
          isDefault: true,
        });
      }
      if (two) {
        normalized.push({
          ...two,
          id: "mega",
          name: "2 сосиски",
          iconKey: "mega",
          isDefault: false,
        });
      }
      return normalized;
    }
  }

  return options
    .filter((o) => o.id === "standard" || o.id === "mega")
    .map((o) => ({
      ...o,
      name: o.id === "standard" ? "1 сосиска" : "2 сосиски",
      iconKey: o.id === "standard" ? ("standard" as const) : ("mega" as const),
      isDefault: o.id === "standard",
    }));
}

/**
 * Группа размеров БЕЗ витринного трима (getSizeVariantGroup для денера
 * скрывает "mega", а для лаваш-догов переименовывает id/названия — это
 * только для отображения на сайте). Админке нужен именно сырой список —
 * иначе редактирование через getSizeVariantGroup необратимо потеряло бы
 * скрытые/переименованные варианты при сохранении.
 */
export function getRawSizeVariantGroup(product: MenuProduct): VariantGroup | null {
  return product.variantGroups?.find(isSizeVariantGroup) ?? null;
}

export function getSizeVariantGroup(product: MenuProduct): VariantGroup | null {
  const group = getRawSizeVariantGroup(product);
  if (!group) return null;
  return trimSizeGroupForCategory(group, product);
}

export function getVolumeVariantGroup(product: MenuProduct): VariantGroup | null {
  return product.variantGroups?.find(isVolumeVariantGroup) ?? null;
}

export function getSauceVariantGroup(product: MenuProduct): VariantGroup | null {
  return product.variantGroups?.find(isSauceVariantGroup) ?? null;
}

function buildSauceVariantGroup(): VariantGroup {
  return {
    id: "sauce",
    name: "Соус",
    kind: "sauce",
    required: true,
    options: [
      {
        id: "classic",
        name: "Классическая",
        price: 0,
        priceDelta: 0,
        isDefault: true,
      },
      {
        id: "cheese",
        name: "Сырная",
        price: SAUCE_PRICE_STEP_RUB,
        priceDelta: SAUCE_PRICE_STEP_RUB,
      },
    ],
  };
}

/**
 * 2026-11-26: витрина больше НЕ дорисовывает шаурме переключатель «Соус: Классическая / Сырная (+30 ₽)».
 * Его не было ни в данных, ни в админке, сервер его не учитывал (цена на сайте расходилась с оплатой),
 * а сырная шаурма в реальном меню — отдельные карточки. Если группа «sauce» придёт из данных — покажется как есть.
 */
export function ensureShawarmaSauceVariants(product: MenuProduct): MenuProduct {
  return product;
}

export function ensureProductExtras(product: MenuProduct): MenuProduct {
  if (!productUsesOptionsModal(product)) return product;

  const extras = product.modifierGroups?.find((g) => g.id === "extras");
  if (extras && extras.modifiers.length >= PRODUCT_EXTRAS_MODIFIER_GROUP.modifiers.length) {
    return product;
  }

  const otherGroups = (product.modifierGroups ?? []).filter((g) => g.id !== "extras");
  return {
    ...product,
    modifierGroups: [...otherGroups, PRODUCT_EXTRAS_MODIFIER_GROUP],
  };
}

/** Гарантирует размеры: шаурма mini/standard/mega, денер mini/standard, лаваш-доги standard/mega. */
export function ensureProductSizeVariants(product: MenuProduct): MenuProduct {
  // Ручные размеры (заданы в админке) — не пересчитываем от basePrice с
  // фиксированным шагом, используем как есть (зеркалит product-size-sync.js
  // на бэкенде, чтобы оптимистичный предпросмотр в админке до сохранения не
  // "перезатирал" введённые значения обратно на авто-шаг).
  if (product.customSizeVariants) return product;
  if (!isSizeCategoryProduct(product)) return product;

  const basePrice = product.priceFrom ?? product.basePrice;
  if (basePrice == null) {
    const existing = getSizeVariantGroup(product);
    if (!existing) return product;
    return {
      ...product,
      variantGroups: (product.variantGroups ?? []).map((group) =>
        trimSizeGroupForCategory(group, product),
      ),
    };
  }

  const baseWeightGrams = product.weightGrams ?? null;
  const sizeGroup = buildLavashAwareSizeGroup(product, basePrice, baseWeightGrams);
  const otherGroups = (product.variantGroups ?? []).filter((g) => !isSizeVariantGroup(g));

  return {
    ...product,
    variantGroups: [...otherGroups, sizeGroup],
  };
}

/** Пересобирает цены объёмов (например 0,3 л / 0,5 л) из базовой цены. */
export function ensureProductVolumeVariants(product: MenuProduct): MenuProduct {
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

export function ensureMenuProductSizes(products: MenuProduct[]): MenuProduct[] {
  // ensureProductExtras (автоподстановка стандартного набора добавок для
  // шаурмы/денера "если их меньше нужного") здесь больше НЕ вызывается:
  // теперь добавки — это то, что явно задал админ через раздел "Добавки"
  // в карточке товара. У нового товара их нет, пока их туда не добавят
  // руками — раньше витрина и админка на лету дорисовывали стандартный
  // набор, из-за чего казалось, что у новых товаров добавки уже есть.
  return products.map((product) =>
    ensureShawarmaSauceVariants(ensureProductVolumeVariants(ensureProductSizeVariants(product))),
  );
}

export function productHasSizePicker(product: MenuProduct): boolean {
  if (!isSizeCategoryProduct(product)) {
    const group = getSizeVariantGroup(product);
    return (group?.options.length ?? 0) > 1;
  }
  return getSizeVariantGroup(product) != null;
}

/** Минимальный вес на карточке — mini или самый лёгкий размер. */
export function productMinWeightGrams(product: MenuProduct): number | null {
  if (product.pieceCount != null) return null;

  const sizeGroup = getSizeVariantGroup(product);
  if (sizeGroup) {
    const mini = sizeGroup.options.find((o) => o.id === "mini");
    if (mini?.weightGrams != null) return mini.weightGrams;

    const weights = sizeGroup.options
      .map((o) => o.weightGrams)
      .filter((w): w is number => w != null);
    if (weights.length > 0) return Math.min(...weights);
  }

  return product.weightGrams ?? null;
}

export function sizeOptionIconKey(option: VariantOption): SizeIconKey {
  if (option.iconKey) return option.iconKey;
  return SIZE_ICON_BY_OPTION_ID[option.id] ?? "standard";
}

export type SizeChoice = { id: SizeIconKey; name: string };

// По меню 13.12: у шаурмы стандарт / мега / кинг сайз (иконки — маленькая / средняя / большая).
const SHAWARMA_SIZE_CHOICES: SizeChoice[] = [
  { id: "mini", name: "Стандарт" },
  { id: "standard", name: "Мега" },
  { id: "mega", name: "Кинг сайз" },
];

// По реальному меню у денера стандарт и мега; мини оставлен в выборе на будущее.
const DONER_SIZE_CHOICES: SizeChoice[] = [
  { id: "mini", name: "Мини" },
  { id: "standard", name: "Стандарт" },
  { id: "mega", name: "Мега" },
];

const LAVASH_SIZE_CHOICES: SizeChoice[] = [
  { id: "standard", name: "1 сосиска" },
  { id: "mega", name: "2 сосиски" },
];

/**
 * Какие варианты размера доступны для выбора в админке — вместо
 * произвольного текста админ выбирает из фиксированного набора мини/
 * стандарт/мега (или свой набор для денера/сосисок), и от выбора
 * автоматически зависит, какая картинка размера показывается на сайте
 * (см. sizeOptionIconKey/ProductSizePicker2).
 */
export function sizeChoicesForProduct(product: MenuProduct): SizeChoice[] {
  if (isDonerProduct(product)) return DONER_SIZE_CHOICES;
  if (isLavashDogProduct(product)) return LAVASH_SIZE_CHOICES;
  return SHAWARMA_SIZE_CHOICES;
}

function defaultSizeOption(group: VariantGroup, _product?: MenuProduct): VariantOption | undefined {
  // isDefault — то, что реально выбрал админ (в т.ч. вручную заданный
  // размер "мини" как размер по умолчанию) — должно иметь приоритет.
  // id==="standard" — только запасной вариант для старых данных без
  // isDefault вообще; раньше стоял ПЕРЕД isDefault, из-за чего отметка
  // "по умолчанию" в админке молча игнорировалась, если в товаре вообще
  // был размер с id "standard" (а он есть почти всегда).
  return (
    group.options.find((o) => o.isDefault) ??
    group.options.find((o) => o.id === "standard") ??
    group.options[Math.floor(group.options.length / 2)] ??
    group.options[0]
  );
}

export function defaultSizeOptionId(product: MenuProduct): string | null {
  const group = getSizeVariantGroup(product);
  if (!group) return null;
  return defaultSizeOption(group, product)?.id ?? null;
}

function defaultSauceOption(group: VariantGroup): VariantOption | undefined {
  return (
    group.options.find((o) => o.id === "classic") ??
    group.options.find((o) => o.isDefault) ??
    group.options[0]
  );
}

export function defaultSauceOptionId(product: MenuProduct): string | null {
  const group = getSauceVariantGroup(product);
  if (!group) return null;
  return defaultSauceOption(group)?.id ?? null;
}

export function buildProductSelections(
  product: MenuProduct,
  sizeOptionId?: string | null,
  sauceOptionId?: string | null,
): ProductSelection[] {
  const groups = product.variantGroups ?? [];
  return groups
    .map((group) => {
      if (isSizeVariantGroup(group)) {
        const optionId =
          sizeOptionId ??
          defaultSizeOption(group, product)?.id ??
          "";
        return { groupId: group.id, optionId };
      }
      if (isSauceVariantGroup(group)) {
        const optionId =
          sauceOptionId ??
          defaultSauceOption(group)?.id ??
          "";
        return { groupId: group.id, optionId };
      }
      const optionId =
        group.options.find((o) => o.isDefault)?.id ?? group.options[0]?.id ?? "";
      return { groupId: group.id, optionId };
    })
    .filter((s) => s.optionId);
}

export function getSelectedOption(
  product: MenuProduct,
  groupId: string,
  selections: ProductSelection[],
): VariantOption | null {
  const group = product.variantGroups?.find((g) => g.id === groupId);
  if (!group) return null;
  const picked = selections.find((s) => s.groupId === groupId)?.optionId;
  const fallbackId = isSizeVariantGroup(group)
    ? defaultSizeOption(group, product)?.id
    : group.options.find((o) => o.isDefault)?.id ?? group.options[0]?.id;
  const optionId = picked ?? fallbackId;
  return group.options.find((o) => o.id === optionId) ?? null;
}

const SIZE_CART_LABELS: Record<string, string> = {
  mini: "Мини",
  standard: "Стандарт",
  mega: "Мега",
};

export function sizeVariantCartLabel(option: VariantOption): string {
  if (option.name) return option.name;
  if (SIZE_CART_LABELS[option.id]) return SIZE_CART_LABELS[option.id];
  if (option.iconKey) return option.iconKey;
  return option.id;
}

export function getSelectedSizeOption(
  product: MenuProduct,
  selections: ProductSelection[],
): VariantOption | null {
  const group = getSizeVariantGroup(product);
  if (!group) return null;
  return getSelectedOption(product, group.id, selections);
}

export function getSelectedSauceOption(
  product: MenuProduct,
  selections: ProductSelection[],
): VariantOption | null {
  const group = getSauceVariantGroup(product);
  if (!group) return null;
  return getSelectedOption(product, group.id, selections);
}

export function variantOptionCartLabel(option: VariantOption): string {
  if (option.name) return option.name;
  if (SIZE_CART_LABELS[option.id]) return SIZE_CART_LABELS[option.id];
  if (option.iconKey) return option.iconKey;
  return option.id;
}

/** Admin helper: mini + фиксированные шаги цены/веса */
export function buildSizeVariantGroup(input: {
  basePrice: number;
  baseWeightGrams?: number | null;
  priceStepRub?: number;
  weightStepGrams?: number;
  includeMega?: boolean;
}): VariantGroup {
  const priceStep = input.priceStepRub ?? 30;
  const weightStep = input.weightStepGrams ?? 30;
  const miniWeight = input.baseWeightGrams ?? undefined;
  const includeMega = input.includeMega !== false;
  const hasWeight = miniWeight != null;

  const options: VariantOption[] = [
    {
      id: "mini",
      name: "Мини",
      iconKey: "mini",
      price: input.basePrice,
      ...(hasWeight ? { weightGrams: miniWeight, weightDelta: 0 } : {}),
      priceDelta: 0,
    },
    {
      id: "standard",
      name: "Стандарт",
      iconKey: "standard",
      price: input.basePrice + priceStep,
      ...(hasWeight ? { weightGrams: miniWeight + weightStep, weightDelta: weightStep } : {}),
      priceDelta: priceStep,
      isDefault: true,
    },
  ];

  if (includeMega) {
    options.push({
      id: "mega",
      name: "Мега",
      iconKey: "mega",
      price: input.basePrice + priceStep * 2,
      ...(hasWeight ? { weightGrams: miniWeight + weightStep * 2, weightDelta: weightStep * 2 } : {}),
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

function buildLavashAwareSizeGroup(
  product: MenuProduct,
  basePrice: number,
  baseWeightGrams: number | null,
): VariantGroup {
  if (!isLavashDogProduct(product)) {
    return buildSizeVariantGroup({
      basePrice,
      baseWeightGrams,
      includeMega: !isDonerProduct(product),
    });
  }

  const priceStep = 30;
  const weightStep = 30;
  const hasWeight = baseWeightGrams != null;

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
        ...(hasWeight ? { weightGrams: baseWeightGrams, weightDelta: 0 } : {}),
        priceDelta: 0,
        isDefault: true,
      },
      {
        id: "mega",
        name: "2 сосиски",
        iconKey: "mega",
        price: basePrice + priceStep,
        ...(hasWeight
          ? { weightGrams: baseWeightGrams + weightStep, weightDelta: weightStep }
          : {}),
        priceDelta: priceStep,
      },
    ],
  };
}
