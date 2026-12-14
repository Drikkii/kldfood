export type Fulfillment = "delivery" | "pickup";

export type Location = {
  id: string;
  name: string;
  address: string;
  city: string;
  pickup: boolean;
  delivery: boolean;
  workHours: string;
};

/** Подкатегория внутри категории (например, «Горячие напитки»). Порядок в массиве = порядок на сайте. */
export type MenuSubcategory = {
  id: string;
  name: string;
  sort?: number;
};

export type MenuCategory = {
  id: string;
  name: string;
  sort: number;
  imageUrl?: string;
  subcategories?: MenuSubcategory[];
};

export type SizeIconKey = "mini" | "standard" | "mega";

/** Admin: kind="size" → UI с иконками; kind="sauce" → классическая/сырная */
export type VariantGroupKind = "size" | "sauce" | "default";

export type VariantOption = {
  id: string;
  name: string;
  price: number;
  weightGrams?: number;
  /** Штук вместо граммов/мл (например, «6 шт») — как у ModifierOption */
  pieceCount?: number;
  /** г — граммы, ml — миллилитры, pcs — штуки (для pieceCount) */
  quantityUnit?: "g" | "ml" | "pcs";
  /** Admin: доплата к mini-тарифу (₽) — используется только в авто-режиме */
  priceDelta?: number;
  /** Admin: прибавка к mini-весу (г) — используется только в авто-режиме */
  weightDelta?: number;
  /** Admin: ключ иконки для kind=size */
  iconKey?: SizeIconKey;
  isDefault?: boolean;
  stopped?: boolean;
  /** id размера в iiko (productSizeId) */
  iikoSizeId?: string;
  /** id блюда в iiko, если этот размер — отдельная позиция в кассе (иначе берётся id товара) */
  iikoProductId?: string;
};

export type VariantGroup = {
  id: string;
  name: string;
  kind?: VariantGroupKind;
  required?: boolean;
  options: VariantOption[];
};

export type ModifierOption = {
  id: string;
  name: string;
  description?: string;
  price: number;
  weightGrams?: number;
  /** Штук вместо граммов/мл (например, «2 соуса») */
  pieceCount?: number;
  /** г — граммы, ml — миллилитры, pcs — штуки (для pieceCount) */
  quantityUnit?: "g" | "ml" | "pcs";
  imageUrl?: string;
  maxQuantity?: number;
  /** Стоп-лист кассы/точки — временно недоступна (видна, но неактивна) */
  stopped?: boolean;
  /** Ручной переключатель в админке — полностью скрыта с сайта */
  hidden?: boolean;
  /** id модификатора в iiko (только админка) */
  iikoProductId?: string;
};

export type ModifierGroup = {
  id: string;
  name: string;
  /** id группы модификаторов в iiko (productGroupId, только админка) */
  iikoGroupId?: string;
  minPick?: number;
  maxPick?: number;
  modifiers: ModifierOption[];
};

/** Ингредиент, который можно убрать из блюда — без цены/веса, но с фото, как у добавки. */
export type RemovableIngredient = {
  id: string;
  name: string;
  imageUrl?: string;
  /** Ручной переключатель в админке — полностью скрыт с сайта */
  hidden?: boolean;
};

export type MenuProduct = {
  id: string;
  categoryId: string;
  /** id подкатегории из category.subcategories; нет — товар идёт в конце раздела без подзаголовка */
  subcategoryId?: string;
  name: string;
  description?: string;
  imageUrl?: string;
  weightGrams?: number;
  /** Подпись на карточке: «370 г», «500 мл», «10 шт» — задаётся вручную в админке */
  quantityLabel?: string;
  /** г — граммы, ml — миллилитры, pcs — штуки (для pieceCount) */
  quantityUnit?: "g" | "ml" | "pcs";
  /** Количество штук вместо граммов (например нагетсы) */
  pieceCount?: number;
  priceFrom?: number;
  basePrice?: number;
  /** Порядок внутри категории (меньше — выше в списке) */
  sort?: number;
  rating?: number;
  /** Стоп-лист кассы/точки — временно недоступен (виден, но неактивен) */
  stopped?: boolean;
  /** Ручной переключатель в админке — полностью скрыт с сайта */
  hidden?: boolean;
  /** id блюда в кассе iiko (только админка; на витрину не отдаётся) */
  iikoProductId?: string;
  /**
   * true — группа размеров (variantGroups, kind="size") задана вручную в
   * админке (своя цена/грамовка на каждый размер) и больше не пересчитывается
   * автоматически от basePrice с фиксированным шагом. Без этого флага цены
   * размеров каждый раз пересобираются заново (см. product-size-sync.js).
   */
  customSizeVariants?: boolean;
  variantGroups?: VariantGroup[];
  modifierGroups?: ModifierGroup[];
  removableIngredients?: RemovableIngredient[];
};

export type CartModifier = {
  modifierId: string;
  quantity: number;
};

export type CartLine = {
  productId: string;
  categoryId?: string;
  imageUrl?: string;
  name: string;
  quantity: number;
  /** Для UI; checkout пересчитывает backend */
  unitPrice: number;
  selections: { groupId: string; optionId: string }[];
  modifiers: CartModifier[];
  variantLabel?: string;
  extrasLabel?: string;
  /** id убранных ингредиентов (RemovableIngredient) */
  excludedIngredientIds?: string[];
  removedLabel?: string;
};

export type OrderCustomer = {
  name: string;
  phone: string;
  email?: string;
};
