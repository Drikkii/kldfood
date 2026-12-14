import type {
  MenuCategory,
  MenuProduct,
  ModifierOption,
  RemovableIngredient,
  VariantOption,
} from "../types/catalog";

/** Строка размера в патче — без id/priceDelta/weightDelta, admin задаёт цену и грамовку/объём/штуки напрямую. */
export type SizeVariantRow = Pick<
  VariantOption,
  | "id"
  | "name"
  | "price"
  | "weightGrams"
  | "pieceCount"
  | "quantityUnit"
  | "isDefault"
  | "iconKey"
  | "iikoSizeId"
  | "iikoProductId"
>;

/** id iiko для размеров/объёмов по id опции — не переводит товар в ручной режим цен. */
export type VariantIikoIds = Record<string, { iikoSizeId?: string; iikoProductId?: string }>;

const base = import.meta.env.VITE_API_URL ?? "";

async function adminFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const url = base ? `${base}${path}` : path;
  const headers = new Headers(init?.headers);
  if (init?.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(url, { ...init, headers });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? res.statusText);
  }
  return res.json() as Promise<T>;
}

export function adminFetchMenu() {
  return adminFetch<{ categories: MenuCategory[]; products: MenuProduct[] }>("/api/admin/menu");
}

export function adminCreateCategory(name?: string) {
  return adminFetch<{ category: MenuCategory }>("/api/admin/menu/categories", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
}

export function adminUpdateCategory(
  id: string,
  patch: Partial<Pick<MenuCategory, "name" | "subcategories">>,
) {
  return adminFetch<{ category: MenuCategory }>(`/api/admin/menu/categories/${id}`, {
    method: "PUT",
    body: JSON.stringify(patch),
  });
}

export function adminDeleteCategory(id: string) {
  return adminFetch<{ ok: boolean; category: MenuCategory }>(`/api/admin/menu/categories/${id}`, {
    method: "DELETE",
  });
}

export function adminUploadCategoryImage(id: string, file: File) {
  const body = new FormData();
  body.append("file", file);
  return adminFetch<{ category: MenuCategory; imageUrl: string }>(
    `/api/admin/menu/categories/${id}/image`,
    { method: "POST", body },
  );
}

export function adminCreateProduct(input: {
  categoryId: string;
  name: string;
  description?: string;
  weightGrams?: number;
  pieceCount?: number;
  quantityUnit?: "g" | "ml" | "pcs";
  price: number;
  iikoProductId?: string;
}) {
  return adminFetch<{ product: MenuProduct }>("/api/admin/menu/products", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function adminUpdateProduct(
  id: string,
  patch: Partial<
    Pick<
      MenuProduct,
      | "name"
      | "description"
      | "weightGrams"
      | "pieceCount"
      | "quantityUnit"
      | "priceFrom"
      | "basePrice"
      | "hidden"
      | "iikoProductId"
      | "subcategoryId"
    >
  > & {
    /** Полный список размеров с собственной ценой/грамовкой — включает ручной режим (customSizeVariants). */
    sizeVariants?: SizeVariantRow[];
    /** true — вернуть авто-расчёт размеров от basePrice (сбросить ручной режим). */
    sizeVariantsAuto?: boolean;
    variantIikoIds?: VariantIikoIds;
    /** id группы «Добавки» в iiko; пустая строка — удалить. */
    iikoModifierGroupId?: string;
  },
) {
  return adminFetch<{ product: MenuProduct }>(`/api/admin/menu/products/${id}`, {
    method: "PUT",
    body: JSON.stringify(patch),
  });
}

export function adminDeleteProduct(id: string) {
  return adminFetch<{ ok: boolean; product: MenuProduct }>(`/api/admin/menu/products/${id}`, {
    method: "DELETE",
  });
}

export function adminUploadProductImage(id: string, file: File) {
  const body = new FormData();
  body.append("file", file);
  return adminFetch<{ product: MenuProduct; imageUrl: string }>(
    `/api/admin/menu/products/${id}/image`,
    { method: "POST", body },
  );
}

export function adminReorderMenuProducts(categoryId: string, order: string[]) {
  return adminFetch<{ products: MenuProduct[] }>(
    `/api/admin/menu/categories/${categoryId}/products/reorder`,
    {
      method: "PUT",
      body: JSON.stringify({ order }),
    },
  );
}

export function adminCreateModifier(
  productId: string,
  input: {
    name: string;
    description?: string;
    price: number;
    weightGrams?: number;
    pieceCount?: number;
    quantityUnit?: "g" | "ml" | "pcs";
    iikoProductId?: string;
  },
) {
  return adminFetch<{ product: MenuProduct; modifier: ModifierOption }>(
    `/api/admin/menu/products/${productId}/modifiers`,
    { method: "POST", body: JSON.stringify(input) },
  );
}

export function adminUpdateModifier(
  productId: string,
  modifierId: string,
  patch: Partial<
    Pick<
      ModifierOption,
      | "name"
      | "description"
      | "price"
      | "weightGrams"
      | "pieceCount"
      | "quantityUnit"
      | "hidden"
      | "iikoProductId"
    >
  >,
) {
  return adminFetch<{ product: MenuProduct; modifier: ModifierOption }>(
    `/api/admin/menu/products/${productId}/modifiers/${modifierId}`,
    { method: "PUT", body: JSON.stringify(patch) },
  );
}

export function adminReorderModifiers(productId: string, order: string[]) {
  return adminFetch<{ product: MenuProduct }>(`/api/admin/menu/products/${productId}/modifiers/reorder`, {
    method: "PUT",
    body: JSON.stringify({ order }),
  });
}

export function adminDeleteModifier(productId: string, modifierId: string) {
  return adminFetch<{ ok: boolean; product: MenuProduct }>(
    `/api/admin/menu/products/${productId}/modifiers/${modifierId}`,
    { method: "DELETE" },
  );
}

export function adminUploadModifierImage(productId: string, modifierId: string, file: File) {
  const body = new FormData();
  body.append("file", file);
  return adminFetch<{ product: MenuProduct; modifier: ModifierOption; imageUrl: string }>(
    `/api/admin/menu/products/${productId}/modifiers/${modifierId}/image`,
    { method: "POST", body },
  );
}

export function adminCreateRemovable(productId: string, input: { name: string }) {
  return adminFetch<{ product: MenuProduct; item: RemovableIngredient }>(
    `/api/admin/menu/products/${productId}/removables`,
    { method: "POST", body: JSON.stringify(input) },
  );
}

export function adminUpdateRemovable(
  productId: string,
  itemId: string,
  patch: Partial<Pick<RemovableIngredient, "name" | "hidden" | "imageUrl">>,
) {
  return adminFetch<{ product: MenuProduct; item: RemovableIngredient }>(
    `/api/admin/menu/products/${productId}/removables/${itemId}`,
    { method: "PUT", body: JSON.stringify(patch) },
  );
}

export function adminReorderRemovables(productId: string, order: string[]) {
  return adminFetch<{ product: MenuProduct }>(`/api/admin/menu/products/${productId}/removables/reorder`, {
    method: "PUT",
    body: JSON.stringify({ order }),
  });
}

export function adminDeleteRemovable(productId: string, itemId: string) {
  return adminFetch<{ ok: boolean; product: MenuProduct }>(
    `/api/admin/menu/products/${productId}/removables/${itemId}`,
    { method: "DELETE" },
  );
}

export function adminUploadRemovableImage(productId: string, itemId: string, file: File) {
  const body = new FormData();
  body.append("file", file);
  return adminFetch<{ product: MenuProduct; item: RemovableIngredient; imageUrl: string }>(
    `/api/admin/menu/products/${productId}/removables/${itemId}/image`,
    { method: "POST", body },
  );
}

/** Позиция справочника iiko: одна добавка/размер/группа на все карточки. */
/** Карточка, где встречается позиция справочника. */
export type IikoDirectoryProductRef = {
  id: string;
  name: string;
  hidden: boolean;
  iikoProductId?: string;
  /** Цена на сайте: добавки — её цена, размера — цена этого размера. */
  price?: number | null;
};

/**
 * Строка справочника (2026-12-13): одна позиция в одной категории с одним id.
 * Копии с разными id — разные строки (в iiko у шаурмы и денера свои добавки и размеры).
 */
export type IikoDirectoryEntry = {
  key: string;
  name: string;
  groupName?: string;
  categoryId: string;
  categoryName: string;
  products: IikoDirectoryProductRef[];
  usedIn: number;
  /** Все копии — в скрытых товарах или скрытые добавки. */
  onlyHidden: boolean;
  iikoProductId?: string;
  iikoGroupId?: string;
  iikoSizeId?: string;
};

export type IikoDirectoryDish = {
  key: string;
  name: string;
  categoryId: string;
  categoryName: string;
  hidden: boolean;
  iikoProductId: string;
  /** Цена на сайте без размеров (у товаров с размерами — в разделе «Размеры»). */
  price: number | null;
  hasSizes: boolean;
  /** Соусы: блюдо в iiko 0 ₽, цена — на вкусе (модификаторе). */
  priceOnModifier?: boolean;
};

export type IikoDirectory = {
  dishes: IikoDirectoryDish[];
  modifiers: IikoDirectoryEntry[];
  modifierGroups: IikoDirectoryEntry[];
  variants: IikoDirectoryEntry[];
};

export type IikoDirectoryPatch = {
  dishes?: Record<string, string>;
  modifiers?: Record<string, string>;
  modifierGroups?: Record<string, string>;
  variants?: Record<string, string>;
};

/** Индекс внешнего меню iiko для сверки (только чтение). */
export type IikoMenuIndex =
  | {
      ok: true;
      menuId: string;
      menuName: string;
      fetchedAt: string;
      items: Record<
        string,
        {
          name: string;
          group: string;
          sizes: { sizeId: string | null; sizeName: string; price: number | null }[];
          modifierGroups: { id: string; name: string; min: number; modifierIds: string[] }[];
        }
      >;
      modifiers: Record<string, { name: string; price: number | null }>;
      modifierGroups: Record<string, { name: string }>;
    }
  | { ok: false; error: string; details?: string };

export function adminVerifyIikoDirectory() {
  return adminFetch<IikoMenuIndex>("/api/admin/menu/iiko-directory/verify");
}

/** Синхронизация цен с iiko (2026-12-14) */
export type PriceSyncChange = { productId: string; product: string; what: string; from: number | null; to: number };
export type PriceSyncLog = {
  lastRun: { at: string; source: string; ok: boolean; error?: string; changed?: number; skipped?: number } | null;
  entries: { at: string; source: string; changes: PriceSyncChange[] }[];
};
export type PriceSyncResult = {
  ok: boolean;
  error?: string;
  at: string;
  changes: PriceSyncChange[];
  skipped: { product: string; what: string; reason: string }[];
};

export function adminFetchPriceSyncLog() {
  return adminFetch<PriceSyncLog>("/api/admin/menu/iiko-price-sync");
}

export function adminRunPriceSync() {
  return adminFetch<{ result: PriceSyncResult; log: PriceSyncLog }>("/api/admin/menu/iiko-price-sync", {
    method: "POST",
    body: "{}",
  });
}

export function adminFetchIikoDirectory() {
  return adminFetch<IikoDirectory>("/api/admin/menu/iiko-directory");
}

export function adminUpdateIikoDirectory(patch: IikoDirectoryPatch) {
  return adminFetch<IikoDirectory>("/api/admin/menu/iiko-directory", {
    method: "PUT",
    body: JSON.stringify(patch),
  });
}
