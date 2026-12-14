import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  adminCreateCategory,
  adminCreateModifier,
  adminCreateProduct,
  adminCreateRemovable,
  adminDeleteCategory,
  adminDeleteModifier,
  adminDeleteProduct,
  adminDeleteRemovable,
  adminFetchMenu,
  adminReorderMenuProducts,
  adminReorderModifiers,
  adminReorderRemovables,
  adminUpdateCategory,
  adminUpdateModifier,
  adminUpdateProduct,
  adminUpdateRemovable,
  adminUploadCategoryImage,
  adminUploadModifierImage,
  adminUploadProductImage,
  adminUploadRemovableImage,
  type VariantIikoIds,
} from "../../api/admin-menu-client";
import { AdminConfirmDialog } from "../../components/admin/AdminConfirmDialog";
import { AdminImageUpload } from "../../components/admin/AdminImageUpload";
import { AdminSubcategoriesEditor } from "../../components/admin/AdminSubcategoriesEditor";
import { AdminProductQuantityField } from "../../components/admin/AdminProductQuantityField";
import { AdminSaveBar } from "../../components/admin/AdminSaveBar";
import { CATALOG_IMAGE_SPECS } from "../../data/catalog-image-specs";
import type {
  MenuCategory,
  MenuProduct,
  ModifierOption,
  RemovableIngredient,
  VariantOption,
} from "../../types/catalog";
import {
  ensureMenuProductSizes,
  getRawSizeVariantGroup,
  isSizeCategoryProduct,
  sizeChoicesForProduct,
} from "../../utils/product-size";
import { sortMenuProducts } from "../../utils/menu-sort";
import {
  buildQuantityPatch,
  readProductQuantity,
  type ProductQuantityUnit,
} from "../../utils/product-quantity";

type ModifierDraft = {
  name: string;
  description: string;
  price: string;
  quantityValue: string;
  quantityUnit: ProductQuantityUnit;
};

const EMPTY_MODIFIER_DRAFT: ModifierDraft = {
  name: "",
  description: "",
  price: "",
  quantityValue: "",
  quantityUnit: "g",
};

function readModifierQuantity(modifier: ModifierOption): { value: string; unit: ProductQuantityUnit } {
  if (modifier.pieceCount != null) return { value: String(modifier.pieceCount), unit: "pcs" };
  if (modifier.weightGrams != null) {
    return { value: String(modifier.weightGrams), unit: modifier.quantityUnit === "ml" ? "ml" : "g" };
  }
  return { value: "", unit: "g" };
}

type ModifierPatch = Partial<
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
>;
type ModifierPatchOrDelete = ModifierPatch | "__delete__";
type ModifierDraftEntry = {
  tempId: string;
  name: string;
  description?: string;
  price: number;
  weightGrams?: number;
  pieceCount?: number;
  quantityUnit?: ProductQuantityUnit;
  iikoProductId?: string;
};

const TEMP_MODIFIER_PREFIX = "temp-";

/** id в iiko — UUID вида 550e8400-e29b-41d4-a716-446655440000. */
const IIKO_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function iikoIdWarning(value: string | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  return IIKO_ID_PATTERN.test(trimmed) ? null : "Не похоже на id iiko (ожидается UUID)";
}

function isTempModifierId(id: string) {
  return id.startsWith(TEMP_MODIFIER_PREFIX);
}

type RemovablePatch = Partial<Pick<RemovableIngredient, "name" | "hidden">>;
type RemovablePatchOrDelete = RemovablePatch | "__delete__";
type RemovableDraftEntry = { tempId: string; name: string };

const TEMP_REMOVABLE_PREFIX = "temp-rem-";

function isTempRemovableId(id: string) {
  return id.startsWith(TEMP_REMOVABLE_PREFIX);
}

/**
 * Патч товара — обычные поля MenuProduct плюс два служебных поля только для
 * запроса: sizeVariants (полный список размеров, каждый — своя цена и
 * грамовка/объём/штуки) и sizeVariantsAuto (сброс на авто-расчёт от
 * basePrice). Сервер сам собирает из sizeVariants настоящую variantGroups.
 */
type ProductPatch = Partial<MenuProduct> & {
  sizeVariants?: VariantOption[];
  sizeVariantsAuto?: boolean;
  variantIikoIds?: VariantIikoIds;
  iikoModifierGroupId?: string;
};

function readSizeOptionQuantity(option: VariantOption): { value: string; unit: ProductQuantityUnit } {
  if (option.pieceCount != null) return { value: String(option.pieceCount), unit: "pcs" };
  if (option.weightGrams != null) {
    return { value: String(option.weightGrams), unit: option.quantityUnit === "ml" ? "ml" : "g" };
  }
  return { value: "", unit: "g" };
}

/** Собирает MenuProduct с обновлённой группой размеров — для оптимистичного превью до сохранения. */
function applySizeVariantsToProduct(product: MenuProduct, options: VariantOption[]): MenuProduct {
  const otherGroups = (product.variantGroups ?? []).filter(
    (g) => !(g.kind === "size" || g.id === "size"),
  );
  const variantGroups =
    options.length > 0
      ? [...otherGroups, { id: "size", name: "Размер", kind: "size" as const, required: true, options }]
      : otherGroups;
  return { ...product, customSizeVariants: true, variantGroups };
}

function productsForCategory(products: MenuProduct[], categoryId: string) {
  return sortMenuProducts(products.filter((p) => p.categoryId === categoryId));
}

type ProductDraft = {
  name: string;
  description: string;
  quantityValue: string;
  quantityUnit: ProductQuantityUnit;
  price: string;
  iikoProductId: string;
};

const EMPTY_PRODUCT_DRAFT: ProductDraft = {
  name: "",
  description: "",
  quantityValue: "",
  quantityUnit: "g",
  price: "",
  iikoProductId: "",
};

export function AdminMenuPage() {
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [products, setProducts] = useState<MenuProduct[]>([]);
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    { kind: "category" | "product"; id: string; name: string } | null
  >(null);
  const [showCreateProduct, setShowCreateProduct] = useState(false);
  const [productDraft, setProductDraft] = useState<ProductDraft>(EMPTY_PRODUCT_DRAFT);
  const [addModifierFor, setAddModifierFor] = useState<string | null>(null);
  const [modifierDraft, setModifierDraft] = useState<ModifierDraft>(EMPTY_MODIFIER_DRAFT);
  const [expandedModifiersFor, setExpandedModifiersFor] = useState<Set<string>>(new Set());
  const [addRemovableFor, setAddRemovableFor] = useState<string | null>(null);
  const [removableDraftName, setRemovableDraftName] = useState("");
  const [expandedRemovablesFor, setExpandedRemovablesFor] = useState<Set<string>>(new Set());
  const [expandedSizesFor, setExpandedSizesFor] = useState<Set<string>>(new Set());
  const [expandedIikoFor, setExpandedIikoFor] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const pendingCategoryPatches = useRef<Map<string, Partial<MenuCategory>>>(new Map());
  const pendingProductPatches = useRef<Map<string, ProductPatch>>(new Map());
  /** productId -> modifierId -> патч, либо "__delete__" — удалить при сохранении. */
  const pendingModifierPatches = useRef<Map<string, Map<string, ModifierPatchOrDelete>>>(new Map());
  /** productId -> черновики новых добавок (временный id, ещё не созданы на сервере). */
  const pendingNewModifiers = useRef<Map<string, ModifierDraftEntry[]>>(new Map());
  /** productId -> itemId убираемого ингредиента -> патч, либо "__delete__". */
  const pendingRemovablePatches = useRef<Map<string, Map<string, RemovablePatchOrDelete>>>(new Map());
  /** productId -> черновики новых убираемых ингредиентов. */
  const pendingNewRemovables = useRef<Map<string, RemovableDraftEntry[]>>(new Map());

  const loadMenu = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminFetchMenu();
      setCategories(data.categories);
      setProducts(ensureMenuProductSizes(data.products));
      setActiveCategoryId((prev) => {
        if (prev && data.categories.some((c) => c.id === prev)) return prev;
        return data.categories[0]?.id ?? null;
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMenu();
  }, [loadMenu]);

  useEffect(() => {
    setShowCreateProduct(false);
    setProductDraft(EMPTY_PRODUCT_DRAFT);
  }, [activeCategoryId]);

  const activeCategory = categories.find((c) => c.id === activeCategoryId) ?? null;
  const categoryProducts = activeCategoryId ? productsForCategory(products, activeCategoryId) : [];
  const subcategoryProductCounts = new Map<string, number>();
  for (const p of categoryProducts) {
    if (p.subcategoryId) subcategoryProductCounts.set(p.subcategoryId, (subcategoryProductCounts.get(p.subcategoryId) ?? 0) + 1);
  }

  async function handleMoveProduct(id: string, delta: -1 | 1) {
    if (!activeCategoryId) return;

    const index = categoryProducts.findIndex((product) => product.id === id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= categoryProducts.length) return;

    const previousProducts = products;
    const nextOrder = [...categoryProducts];
    [nextOrder[index], nextOrder[target]] = [nextOrder[target], nextOrder[index]];

    const reordered = nextOrder.map((product, sortIndex) => ({ ...product, sort: sortIndex }));
    setProducts((prev) => {
      const others = prev.filter((p) => p.categoryId !== activeCategoryId);
      return [...others, ...reordered];
    });

    setBusyKey("__reorder");
    try {
      const { products: saved } = await adminReorderMenuProducts(
        activeCategoryId,
        nextOrder.map((product) => product.id),
      );
      setProducts((prev) => {
        const others = prev.filter((p) => p.categoryId !== activeCategoryId);
        return [...others, ...ensureMenuProductSizes(saved)];
      });
      setMessage("Порядок сохранён");
    } catch {
      setProducts(previousProducts);
      setMessage("Не удалось изменить порядок");
    } finally {
      setBusyKey(null);
    }
  }

  function stageCategoryChange(id: string, patch: Partial<MenuCategory>) {
    setCategories((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    const existing = pendingCategoryPatches.current.get(id) ?? {};
    pendingCategoryPatches.current.set(id, { ...existing, ...patch });
    setDirty(true);
  }

  function stageProductChange(id: string, patch: Partial<MenuProduct>) {
    setProducts((prev) =>
      prev.map((p) => (p.id === id ? ensureMenuProductSizes([{ ...p, ...patch }])[0] : p)),
    );
    const existing = pendingProductPatches.current.get(id) ?? {};
    pendingProductPatches.current.set(id, { ...existing, ...patch });
    setDirty(true);
  }

  function stageQuantityChange(id: string, value: string, unit: ProductQuantityUnit) {
    stageProductChange(id, buildQuantityPatch(value, unit));
  }

  /** Полный список размеров товара — цена/грамовка каждого размера своя, без шага и без basePrice. */
  function stageSizeVariantsChange(productId: string, options: VariantOption[]) {
    setProducts((prev) =>
      prev.map((p) => (p.id === productId ? applySizeVariantsToProduct(p, options) : p)),
    );
    const existing = pendingProductPatches.current.get(productId) ?? {};
    pendingProductPatches.current.set(productId, { ...existing, sizeVariants: options, customSizeVariants: true });
    setDirty(true);
  }

  function addSizeOptionRow(product: MenuProduct) {
    const group = getRawSizeVariantGroup(product);
    const options = group ? [...group.options] : [];
    const usedIds = new Set(options.map((o) => o.id));
    // Шаурма/денер/лаваш-доги — размер из списка (от него зависит картинка размера);
    // остальное (наггетсы, крылья…) — своё название, например «8 шт».
    const fixedChoices = isSizeCategoryProduct(product);
    const choices = sizeChoicesForProduct(product);
    const choice = fixedChoices
      ? choices.find((c) => !usedIds.has(c.id)) ?? choices[0]
      : { id: `opt-${Math.random().toString(36).slice(2, 10)}`, name: `Вариант ${options.length + 1}` };
    const option: VariantOption = {
      id: choice.id,
      name: choice.name,
      ...(fixedChoices ? { iconKey: choice.id as VariantOption["iconKey"] } : {}),
      price: options.length === 0 ? product.priceFrom ?? product.basePrice ?? 0 : 0,
      isDefault: options.length === 0,
      ...(options.length === 0 && product.weightGrams != null
        ? { weightGrams: product.weightGrams, quantityUnit: product.quantityUnit === "ml" ? "ml" : "g" }
        : {}),
    };
    stageSizeVariantsChange(product.id, [...options, option]);
    setExpandedSizesFor((prev) => new Set(prev).add(product.id));
  }

  function updateSizeOptionRow(product: MenuProduct, index: number, patch: Partial<VariantOption>) {
    const group = getRawSizeVariantGroup(product);
    if (!group) return;
    const options = group.options.map((o, i) => (i === index ? { ...o, ...patch } : o));
    stageSizeVariantsChange(product.id, options);
  }

  function setDefaultSizeOptionRow(product: MenuProduct, index: number) {
    const group = getRawSizeVariantGroup(product);
    if (!group) return;
    const options = group.options.map((o, i) => ({ ...o, isDefault: i === index }));
    stageSizeVariantsChange(product.id, options);
  }

  function moveSizeOptionRow(product: MenuProduct, index: number, delta: -1 | 1) {
    const group = getRawSizeVariantGroup(product);
    if (!group) return;
    const target = index + delta;
    if (target < 0 || target >= group.options.length) return;
    const options = [...group.options];
    [options[index], options[target]] = [options[target], options[index]];
    stageSizeVariantsChange(product.id, options);
  }

  function removeSizeOptionRow(product: MenuProduct, index: number) {
    const group = getRawSizeVariantGroup(product);
    if (!group) return;
    const removedWasDefault = group.options[index]?.isDefault;
    const options = group.options.filter((_, i) => i !== index);
    if (removedWasDefault && options.length > 0 && !options.some((o) => o.isDefault)) {
      options[0] = { ...options[0], isDefault: true };
    }
    stageSizeVariantsChange(product.id, options);
  }

  function toggleSizesExpanded(productId: string) {
    setExpandedSizesFor((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  }

  function toggleIikoExpanded(productId: string) {
    setExpandedIikoFor((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  }

  /**
   * id iiko блюда для отдельного размера. Идёт отдельным полем патча (variantIikoIds),
   * а не через sizeVariants — иначе товар перешёл бы в ручной режим цен размеров.
   * id самих размеров (iikoSizeId) задаются в справочнике iiko.
   */
  function stageVariantIikoId(productId: string, optionId: string, key: "iikoProductId", value: string) {
    setProducts((prev) =>
      prev.map((p) =>
        p.id !== productId
          ? p
          : {
              ...p,
              variantGroups: p.variantGroups?.map((group) => ({
                ...group,
                options: group.options.map((o) => (o.id === optionId ? { ...o, [key]: value } : o)),
              })),
            },
      ),
    );
    const existing = pendingProductPatches.current.get(productId) ?? {};
    const ids = existing.variantIikoIds ?? {};
    pendingProductPatches.current.set(productId, {
      ...existing,
      variantIikoIds: { ...ids, [optionId]: { ...ids[optionId], [key]: value } },
    });
    setDirty(true);
  }

  /**
   * Сколько id iiko не заполнено у товара — для подписи блока «Касса iiko».
   * Скрытые добавки/размеры не считаются: их нельзя заказать, в iiko их может и не быть (2026-12-14).
   */
  function countMissingIikoIds(product: MenuProduct): number {
    let missing = product.iikoProductId?.trim() ? 0 : 1;
    for (const group of product.variantGroups ?? []) {
      for (const option of group.options) {
        if ((option as { hidden?: boolean }).hidden) continue;
        if (!option.iikoSizeId?.trim()) missing += 1;
      }
    }
    for (const modifier of product.modifierGroups?.[0]?.modifiers ?? []) {
      if (modifier.hidden) continue;
      if (!modifier.iikoProductId?.trim()) missing += 1;
    }
    return missing;
  }

  function recomputeDirty() {
    const hasCategory = pendingCategoryPatches.current.size > 0;
    const hasProduct = pendingProductPatches.current.size > 0;
    const hasModifierPatch = [...pendingModifierPatches.current.values()].some((m) => m.size > 0);
    const hasNewModifier = [...pendingNewModifiers.current.values()].some((arr) => arr.length > 0);
    const hasRemovablePatch = [...pendingRemovablePatches.current.values()].some((m) => m.size > 0);
    const hasNewRemovable = [...pendingNewRemovables.current.values()].some((arr) => arr.length > 0);
    setDirty(
      hasCategory || hasProduct || hasModifierPatch || hasNewModifier || hasRemovablePatch || hasNewRemovable,
    );
  }

  /** Прогоняет создание/правку/удаление добавок одного товара строго по очереди (один файл на сервере). */
  async function flushModifierOpsForProduct(productId: string): Promise<MenuProduct | null> {
    const drafts = pendingNewModifiers.current.get(productId) ?? [];
    const patches = pendingModifierPatches.current.get(productId);
    const patchEntries = patches ? [...patches.entries()] : [];

    let lastProduct: MenuProduct | null = null;

    for (const draft of drafts) {
      const { tempId: _tempId, ...input } = draft;
      const { product } = await adminCreateModifier(productId, input);
      lastProduct = product;
    }

    for (const [modifierId, patch] of patchEntries) {
      if (patch === "__delete__") {
        const { product } = await adminDeleteModifier(productId, modifierId);
        lastProduct = product;
      } else {
        const { product } = await adminUpdateModifier(productId, modifierId, patch);
        lastProduct = product;
      }
    }

    return lastProduct;
  }

  /** То же самое для убираемых ингредиентов. */
  async function flushRemovableOpsForProduct(productId: string): Promise<MenuProduct | null> {
    const drafts = pendingNewRemovables.current.get(productId) ?? [];
    const patches = pendingRemovablePatches.current.get(productId);
    const patchEntries = patches ? [...patches.entries()] : [];

    let lastProduct: MenuProduct | null = null;

    for (const draft of drafts) {
      const { product } = await adminCreateRemovable(productId, { name: draft.name });
      lastProduct = product;
    }

    for (const [itemId, patch] of patchEntries) {
      if (patch === "__delete__") {
        const { product } = await adminDeleteRemovable(productId, itemId);
        lastProduct = product;
      } else {
        const { product } = await adminUpdateRemovable(productId, itemId, patch);
        lastProduct = product;
      }
    }

    return lastProduct;
  }

  async function handleSaveAll() {
    const productIdsWithModifierOps = new Set([
      ...pendingModifierPatches.current.keys(),
      ...pendingNewModifiers.current.keys(),
    ]);
    const productIdsWithRemovableOps = new Set([
      ...pendingRemovablePatches.current.keys(),
      ...pendingNewRemovables.current.keys(),
    ]);
    const allProductIds = new Set([
      ...pendingProductPatches.current.keys(),
      ...productIdsWithModifierOps,
      ...productIdsWithRemovableOps,
    ]);
    const categoryEntries = [...pendingCategoryPatches.current.entries()];

    if (categoryEntries.length === 0 && allProductIds.size === 0) return;

    setSaving(true);
    setSaveError(null);

    try {
      const [categoryResults, productResults] = await Promise.all([
        Promise.all(categoryEntries.map(([id, patch]) => adminUpdateCategory(id, patch))),
        Promise.all(
          [...allProductIds].map(async (productId) => {
            // Патч скалярных полей и операции с добавками/убираемыми
            // ингредиентами — строго по очереди для одного товара (иначе
            // несколько запросов читают/пишут один и тот же файл
            // параллельно, и один результат может затереть другой).
            let product: MenuProduct | null = null;
            const scalarPatch = pendingProductPatches.current.get(productId);
            if (scalarPatch) {
              const result = await adminUpdateProduct(productId, scalarPatch);
              product = result.product;
            }
            if (productIdsWithModifierOps.has(productId)) {
              const modifierProduct = await flushModifierOpsForProduct(productId);
              if (modifierProduct) product = modifierProduct;
            }
            if (productIdsWithRemovableOps.has(productId)) {
              const removableProduct = await flushRemovableOpsForProduct(productId);
              if (removableProduct) product = removableProduct;
            }
            return { id: productId, product };
          }),
        ),
      ]);

      setCategories((prev) =>
        prev.map((c) => categoryResults.find((r) => r.category.id === c.id)?.category ?? c),
      );
      setProducts((prev) =>
        prev.map((p) => {
          const saved = productResults.find((r) => r.id === p.id)?.product;
          return saved ? ensureMenuProductSizes([saved])[0] : p;
        }),
      );

      for (const [id] of categoryEntries) pendingCategoryPatches.current.delete(id);
      for (const id of allProductIds) {
        pendingProductPatches.current.delete(id);
        pendingModifierPatches.current.delete(id);
        pendingNewModifiers.current.delete(id);
        pendingRemovablePatches.current.delete(id);
        pendingNewRemovables.current.delete(id);
      }
      recomputeDirty();
      setMessage("Сохранено");
    } catch {
      setSaveError("Не удалось сохранить изменения");
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateCategory() {
    setBusyKey("create-category");
    try {
      const { category } = await adminCreateCategory();
      setCategories((prev) => [...prev, category]);
      setActiveCategoryId(category.id);
      setMessage("Категория создана");
    } catch {
      setMessage("Не удалось создать категорию");
    } finally {
      setBusyKey(null);
    }
  }

  function requestDeleteCategory(id: string) {
    const cat = categories.find((c) => c.id === id);
    if (!cat) return;
    setDeleteTarget({ kind: "category", id: cat.id, name: cat.name });
  }

  function requestDeleteProduct(id: string) {
    const product = products.find((p) => p.id === id);
    if (!product) return;
    setDeleteTarget({ kind: "product", id: product.id, name: product.name });
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    if (deleteTarget.kind === "product") {
      await confirmDeleteProduct();
    } else {
      await confirmDeleteCategory();
    }
  }

  async function confirmDeleteProduct() {
    if (!deleteTarget || deleteTarget.kind !== "product") return;
    const { id } = deleteTarget;

    setBusyKey(`delete:${id}`);
    try {
      await adminDeleteProduct(id);
      setProducts((prev) => prev.filter((p) => p.id !== id));
      pendingProductPatches.current.delete(id);
      pendingModifierPatches.current.delete(id);
      pendingNewModifiers.current.delete(id);
      pendingRemovablePatches.current.delete(id);
      pendingNewRemovables.current.delete(id);
      recomputeDirty();
      setDeleteTarget(null);
      setMessage("Товар удалён");
    } catch {
      setMessage("Не удалось удалить товар");
    } finally {
      setBusyKey(null);
    }
  }

  async function confirmDeleteCategory() {
    if (!deleteTarget || deleteTarget.kind !== "category") return;
    const { id } = deleteTarget;

    setBusyKey(`delete:${id}`);
    try {
      await adminDeleteCategory(id);
      const nextCategories = categories.filter((c) => c.id !== id);
      setCategories(nextCategories);
      if (activeCategoryId === id) {
        setActiveCategoryId(nextCategories[0]?.id ?? null);
      }
      setDeleteTarget(null);
      setMessage("Категория удалена");
    } catch (err) {
      const msg = err instanceof Error && err.message === "category_has_products"
        ? "Сначала удалите или перенесите товары из категории"
        : "Не удалось удалить категорию";
      setMessage(msg);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCreateProduct() {
    if (!activeCategoryId) return;

    const name = productDraft.name.trim();
    if (!name) {
      setMessage("Укажите название товара");
      return;
    }

    setBusyKey("create-product");
    try {
      const quantityPatch = buildQuantityPatch(
        productDraft.quantityValue,
        productDraft.quantityUnit,
      );
      const { product } = await adminCreateProduct({
        categoryId: activeCategoryId,
        name,
        description: productDraft.description.trim(),
        price: Number(productDraft.price) || 0,
        ...quantityPatch,
        ...(productDraft.iikoProductId.trim() ? { iikoProductId: productDraft.iikoProductId.trim() } : {}),
      });
      setProducts((prev) => [...prev, ensureMenuProductSizes([product])[0]]);
      setProductDraft(EMPTY_PRODUCT_DRAFT);
      setShowCreateProduct(false);
      setMessage("Товар создан");
    } catch {
      setMessage("Не удалось создать товар");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCategoryImageUpload(file: File) {
    if (!activeCategoryId) return;
    setBusyKey(`img:cat:${activeCategoryId}`);
    try {
      const { category } = await adminUploadCategoryImage(activeCategoryId, file);
      setCategories((prev) => prev.map((c) => (c.id === category.id ? category : c)));
      setMessage("Фото категории обновлено");
    } catch {
      setMessage("Ошибка загрузки фото");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleProductImageUpload(productId: string, file: File) {
    setBusyKey(`img:prod:${productId}`);
    try {
      const { product } = await adminUploadProductImage(productId, file);
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? ensureMenuProductSizes([product])[0] : p)),
      );
      setMessage("Фото товара обновлено");
    } catch {
      setMessage("Ошибка загрузки фото");
    } finally {
      setBusyKey(null);
    }
  }

  function toggleModifiersExpanded(productId: string) {
    setExpandedModifiersFor((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  }

  function replaceProductFromServer(product: MenuProduct) {
    setProducts((prev) =>
      prev.map((p) => (p.id === product.id ? ensureMenuProductSizes([product])[0] : p)),
    );
  }

  /** Мгновенно отражает правку добавки в UI, без запроса. */
  function updateModifierLocal(productId: string, modifierId: string, patch: Partial<ModifierOption>) {
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== productId || !p.modifierGroups) return p;
        return {
          ...p,
          modifierGroups: p.modifierGroups.map((group) => ({
            ...group,
            modifiers: group.modifiers.map((m) => (m.id === modifierId ? { ...m, ...patch } : m)),
          })),
        };
      }),
    );
  }

  /**
   * Правка добавки — как stageProductChange: мгновенно в UI, запрос уходит
   * только по кнопке «Сохранить изменения». Для ещё не созданной (черновик,
   * temp-id) добавки правим сам черновик, а не отдельный патч.
   */
  function stageModifierChange(productId: string, modifierId: string, patch: ModifierPatch) {
    updateModifierLocal(productId, modifierId, patch);

    if (isTempModifierId(modifierId)) {
      const drafts = pendingNewModifiers.current.get(productId);
      const draft = drafts?.find((d) => d.tempId === modifierId);
      if (draft) Object.assign(draft, patch);
    } else {
      const productMap = pendingModifierPatches.current.get(productId) ?? new Map();
      const existing = productMap.get(modifierId);
      const merged: ModifierPatchOrDelete =
        existing && existing !== "__delete__" ? { ...existing, ...patch } : patch;
      productMap.set(modifierId, merged);
      pendingModifierPatches.current.set(productId, productMap);
    }
    setDirty(true);
  }

  /** Добавляет черновик добавки локально — реально создастся на сервере при «Сохранить изменения». */
  function addDraftModifier(productId: string) {
    const name = modifierDraft.name.trim();
    if (!name) {
      setMessage("Укажите название добавки");
      return;
    }

    const quantityPatch = buildQuantityPatch(modifierDraft.quantityValue, modifierDraft.quantityUnit);
    const tempId = `${TEMP_MODIFIER_PREFIX}${Math.random().toString(36).slice(2, 10)}`;
    const draft: ModifierDraftEntry = {
      tempId,
      name,
      description: modifierDraft.description.trim() || undefined,
      price: Number(modifierDraft.price) || 0,
      ...quantityPatch,
    };

    const entries = pendingNewModifiers.current.get(productId) ?? [];
    pendingNewModifiers.current.set(productId, [...entries, draft]);

    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== productId) return p;
        const groups = p.modifierGroups ? [...p.modifierGroups] : [];
        const newModifier: ModifierOption = {
          id: tempId,
          name: draft.name,
          description: draft.description,
          price: draft.price,
          weightGrams: draft.weightGrams,
          pieceCount: draft.pieceCount,
          quantityUnit: draft.quantityUnit,
        };
        const groupIndex = groups.findIndex((g) => g.id === "extras");
        if (groupIndex < 0) {
          groups.push({ id: "extras", name: "Добавки", minPick: 0, maxPick: 20, modifiers: [newModifier] });
        } else {
          groups[groupIndex] = {
            ...groups[groupIndex],
            modifiers: [...groups[groupIndex].modifiers, newModifier],
          };
        }
        return { ...p, modifierGroups: groups };
      }),
    );

    setModifierDraft(EMPTY_MODIFIER_DRAFT);
    setAddModifierFor(null);
    setDirty(true);
  }

  /**
   * Убирает строку добавки из UI сразу. Если добавка ещё не была создана на
   * сервере (temp-id) — просто выкидывает черновик, без запроса. Иначе
   * ставит в очередь на удаление при «Сохранить изменения».
   */
  function removeModifierRow(productId: string, modifierId: string) {
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== productId || !p.modifierGroups) return p;
        return {
          ...p,
          modifierGroups: p.modifierGroups.map((group) => ({
            ...group,
            modifiers: group.modifiers.filter((m) => m.id !== modifierId),
          })),
        };
      }),
    );

    if (isTempModifierId(modifierId)) {
      const entries = pendingNewModifiers.current.get(productId);
      if (entries) {
        pendingNewModifiers.current.set(
          productId,
          entries.filter((d) => d.tempId !== modifierId),
        );
      }
    } else {
      const productMap = pendingModifierPatches.current.get(productId) ?? new Map();
      productMap.set(modifierId, "__delete__");
      pendingModifierPatches.current.set(productId, productMap);
    }
    recomputeDirty();
  }

  /**
   * Порядок добавок меняется сразу (не через "Сохранить изменения") — как
   * и порядок товаров в категории. Работает только пока у товара нет
   * несохранённых новых добавок (temp-id ещё не существует на сервере,
   * его нельзя включить в порядок).
   */
  async function handleMoveModifier(productId: string, modifierId: string, delta: -1 | 1) {
    const product = products.find((p) => p.id === productId);
    const modifiers = product?.modifierGroups?.[0]?.modifiers ?? [];
    const index = modifiers.findIndex((m) => m.id === modifierId);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= modifiers.length) return;

    const reordered = [...modifiers];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];

    const previousProducts = products;
    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId && p.modifierGroups
          ? { ...p, modifierGroups: [{ ...p.modifierGroups[0], modifiers: reordered }] }
          : p,
      ),
    );

    setBusyKey(`reorder-mod:${productId}`);
    try {
      const { product: saved } = await adminReorderModifiers(
        productId,
        reordered.map((m) => m.id),
      );
      replaceProductFromServer(saved);
    } catch {
      setProducts(previousProducts);
      setMessage("Не удалось изменить порядок добавок");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleModifierImageUpload(productId: string, modifierId: string, file: File) {
    if (isTempModifierId(modifierId)) return;
    setBusyKey(`img:mod:${modifierId}`);
    try {
      const { product } = await adminUploadModifierImage(productId, modifierId, file);
      replaceProductFromServer(product);
      setMessage("Фото добавки обновлено");
    } catch {
      setMessage("Ошибка загрузки фото");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRemovableImageUpload(productId: string, itemId: string, file: File) {
    if (isTempRemovableId(itemId)) return;
    setBusyKey(`img:rem:${itemId}`);
    try {
      const { product } = await adminUploadRemovableImage(productId, itemId, file);
      replaceProductFromServer(product);
      setMessage("Фото ингредиента обновлено");
    } catch {
      setMessage("Ошибка загрузки фото");
    } finally {
      setBusyKey(null);
    }
  }

  function toggleRemovablesExpanded(productId: string) {
    setExpandedRemovablesFor((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  }

  function updateRemovableLocal(productId: string, itemId: string, patch: Partial<RemovableIngredient>) {
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== productId || !p.removableIngredients) return p;
        return {
          ...p,
          removableIngredients: p.removableIngredients.map((r) => (r.id === itemId ? { ...r, ...patch } : r)),
        };
      }),
    );
  }

  function stageRemovableChange(productId: string, itemId: string, patch: RemovablePatch) {
    updateRemovableLocal(productId, itemId, patch);

    if (isTempRemovableId(itemId)) {
      const drafts = pendingNewRemovables.current.get(productId);
      const draft = drafts?.find((d) => d.tempId === itemId);
      if (draft && patch.name !== undefined) draft.name = patch.name;
    } else {
      const productMap = pendingRemovablePatches.current.get(productId) ?? new Map();
      const existing = productMap.get(itemId);
      const merged: RemovablePatchOrDelete =
        existing && existing !== "__delete__" ? { ...existing, ...patch } : patch;
      productMap.set(itemId, merged);
      pendingRemovablePatches.current.set(productId, productMap);
    }
    setDirty(true);
  }

  function addDraftRemovable(productId: string) {
    const name = removableDraftName.trim();
    if (!name) {
      setMessage("Укажите название ингредиента");
      return;
    }

    const tempId = `${TEMP_REMOVABLE_PREFIX}${Math.random().toString(36).slice(2, 10)}`;
    const draft: RemovableDraftEntry = { tempId, name };

    const entries = pendingNewRemovables.current.get(productId) ?? [];
    pendingNewRemovables.current.set(productId, [...entries, draft]);

    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== productId) return p;
        const list = p.removableIngredients ? [...p.removableIngredients] : [];
        list.push({ id: tempId, name });
        return { ...p, removableIngredients: list };
      }),
    );

    setRemovableDraftName("");
    setAddRemovableFor(null);
    setDirty(true);
  }

  function removeRemovableRow(productId: string, itemId: string) {
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== productId || !p.removableIngredients) return p;
        return { ...p, removableIngredients: p.removableIngredients.filter((r) => r.id !== itemId) };
      }),
    );

    if (isTempRemovableId(itemId)) {
      const entries = pendingNewRemovables.current.get(productId);
      if (entries) {
        pendingNewRemovables.current.set(
          productId,
          entries.filter((d) => d.tempId !== itemId),
        );
      }
    } else {
      const productMap = pendingRemovablePatches.current.get(productId) ?? new Map();
      productMap.set(itemId, "__delete__");
      pendingRemovablePatches.current.set(productId, productMap);
    }
    recomputeDirty();
  }

  /** Порядок убираемых ингредиентов — сразу, как и порядок добавок/товаров. */
  async function handleMoveRemovable(productId: string, itemId: string, delta: -1 | 1) {
    const product = products.find((p) => p.id === productId);
    const list = product?.removableIngredients ?? [];
    const index = list.findIndex((r) => r.id === itemId);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= list.length) return;

    const reordered = [...list];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];

    const previousProducts = products;
    setProducts((prev) =>
      prev.map((p) => (p.id === productId ? { ...p, removableIngredients: reordered } : p)),
    );

    setBusyKey(`reorder-rem:${productId}`);
    try {
      const { product: saved } = await adminReorderRemovables(
        productId,
        reordered.map((r) => r.id),
      );
      replaceProductFromServer(saved);
    } catch {
      setProducts(previousProducts);
      setMessage("Не удалось изменить порядок ингредиентов");
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="admin-page">
      <header className="admin-page__header">
        <div>
          <h1 className="admin-page__title">Меню</h1>
          <p className="admin-page__desc">
            Категории и товары. Фото автоматически конвертируются в WebP. Текстовые поля
            сохраняются кнопкой «Сохранить изменения» внизу справа.
          </p>
        </div>
        <button
          type="button"
          className="admin-page__primary"
          disabled={busyKey === "create-category"}
          onClick={() => void handleCreateCategory()}
        >
          + Категория
        </button>
      </header>

      {message ? <p className="admin-page__toast">{message}</p> : null}
      {loading ? <p className="admin-page__loading">Загрузка…</p> : null}

      {!loading && categories.length === 0 ? (
        <div className="admin-page__empty">
          <p>Категорий пока нет.</p>
          <button type="button" className="admin-page__primary" onClick={() => void handleCreateCategory()}>
            Создать категорию
          </button>
        </div>
      ) : null}

      {!loading && categories.length > 0 ? (
        <>
          <nav className="admin-menu-tabs" aria-label="Категории меню">
            {categories.map((category) => (
              <button
                key={category.id}
                type="button"
                className={`admin-menu-tabs__tab${category.id === activeCategoryId ? " is-active" : ""}`}
                onClick={() => setActiveCategoryId(category.id)}
              >
                {category.name}
              </button>
            ))}
          </nav>

          {activeCategory ? (
            <section className="admin-menu-panel">
              <header className="admin-menu-panel__header">
                <label className="admin-field admin-field--grow">
                  <span className="admin-field__label">Название категории</span>
                  <input
                    className="admin-field__input"
                    value={activeCategory.name}
                    disabled={busyKey?.startsWith(`delete:${activeCategory.id}`) ?? false}
                    onChange={(event) =>
                      stageCategoryChange(activeCategory.id, { name: event.target.value })
                    }
                  />
                </label>
                <button
                  type="button"
                  className="admin-slide-editor__delete"
                  disabled={Boolean(busyKey)}
                  onClick={() => requestDeleteCategory(activeCategory.id)}
                >
                  Удалить категорию
                </button>
              </header>

              <AdminImageUpload
                spec={CATALOG_IMAGE_SPECS.category}
                imageUrl={activeCategory.imageUrl}
                variant="category-tile"
                previewCaption={activeCategory.name}
                previewCategoryId={activeCategory.id}
                busy={busyKey === `img:cat:${activeCategory.id}`}
                onPick={(file) => void handleCategoryImageUpload(file)}
              />

              <AdminSubcategoriesEditor
                subcategories={activeCategory.subcategories ?? []}
                productCounts={subcategoryProductCounts}
                disabled={Boolean(busyKey)}
                onChange={(next) => stageCategoryChange(activeCategory.id, { subcategories: next })}
              />

              <div className="admin-menu-panel__products-head">
                <div>
                  <h2 className="admin-menu-panel__products-title">
                    Товары ({categoryProducts.length})
                  </h2>
                  {categoryProducts.length > 1 ? (
                    <p className="admin-menu-panel__products-hint">
                      Меняйте порядок кнопками ↑ ↓ — так же отображается на сайте.
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  className="admin-page__primary admin-page__primary--small"
                  disabled={Boolean(busyKey)}
                  onClick={() => setShowCreateProduct((open) => !open)}
                >
                  {showCreateProduct ? "Отмена" : "+ Товар"}
                </button>
              </div>

              {showCreateProduct ? (
                <form
                  className="admin-menu-product-create"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void handleCreateProduct();
                  }}
                >
                  <label className="admin-field">
                    <span className="admin-field__label">Название</span>
                    <input
                      className="admin-field__input"
                      value={productDraft.name}
                      autoFocus
                      onChange={(event) =>
                        setProductDraft((draft) => ({ ...draft, name: event.target.value }))
                      }
                    />
                  </label>
                  <AdminProductQuantityField
                    value={productDraft.quantityValue}
                    unit={productDraft.quantityUnit}
                    onValueChange={(quantityValue) =>
                      setProductDraft((draft) => ({ ...draft, quantityValue }))
                    }
                    onUnitChange={(quantityUnit) =>
                      setProductDraft((draft) => ({ ...draft, quantityUnit }))
                    }
                  />
                  <label className="admin-field admin-field--wide">
                    <span className="admin-field__label">Описание</span>
                    <textarea
                      className="admin-field__textarea"
                      rows={3}
                      value={productDraft.description}
                      onChange={(event) =>
                        setProductDraft((draft) => ({ ...draft, description: event.target.value }))
                      }
                    />
                  </label>
                  <label className="admin-field">
                    <span className="admin-field__label">Цена, ₽</span>
                    <input
                      className="admin-field__input"
                      type="number"
                      min={0}
                      value={productDraft.price}
                      onChange={(event) =>
                        setProductDraft((draft) => ({ ...draft, price: event.target.value }))
                      }
                    />
                  </label>
                  <label className="admin-field admin-field--wide">
                    <span className="admin-field__label">ID блюда в iiko (можно позже)</span>
                    <input
                      className="admin-field__input"
                      placeholder="00000000-0000-0000-0000-000000000000"
                      value={productDraft.iikoProductId}
                      onChange={(event) =>
                        setProductDraft((draft) => ({ ...draft, iikoProductId: event.target.value }))
                      }
                    />
                    {iikoIdWarning(productDraft.iikoProductId) ? (
                      <span className="admin-field__hint admin-field__hint--warn">
                        {iikoIdWarning(productDraft.iikoProductId)}
                      </span>
                    ) : null}
                  </label>
                  <button
                    type="submit"
                    className="admin-page__primary"
                    disabled={busyKey === "create-product"}
                  >
                    {busyKey === "create-product" ? "Создание…" : "Создать товар"}
                  </button>
                </form>
              ) : null}

              {categoryProducts.length === 0 && !showCreateProduct ? (
                <p className="admin-menu-panel__empty">В этой категории пока нет товаров.</p>
              ) : (
                <ul className="admin-menu-products">
                  {categoryProducts.map((product, index) => {
                    const quantity = readProductQuantity(product);
                    const reorderBusy = busyKey === "__reorder";
                    const sizeGroup = getRawSizeVariantGroup(product);
                    const hasSizes = Boolean(sizeGroup?.options.length);
                    return (
                    <li
                      className={`admin-menu-product${product.hidden ? " is-hidden" : ""}`}
                      key={product.id}
                    >
                      <AdminImageUpload
                        spec={CATALOG_IMAGE_SPECS.product}
                        imageUrl={product.imageUrl}
                        compact
                        busy={busyKey === `img:prod:${product.id}`}
                        onPick={(file) => void handleProductImageUpload(product.id, file)}
                      />
                      <div className="admin-menu-product__fields">
                        <header className="admin-menu-product__head">
                          <span className="admin-menu-product__position">
                            Позиция {index + 1} из {categoryProducts.length}
                          </span>
                          <div className="admin-slide-editor__header-actions">
                            {categoryProducts.length > 1 ? (
                              <div className="admin-slide-editor__reorder">
                                <button
                                  type="button"
                                  className="admin-slide-editor__reorder-btn"
                                  aria-label="Переместить выше"
                                  disabled={reorderBusy || index === 0}
                                  onClick={() => void handleMoveProduct(product.id, -1)}
                                >
                                  ↑
                                </button>
                                <button
                                  type="button"
                                  className="admin-slide-editor__reorder-btn"
                                  aria-label="Переместить ниже"
                                  disabled={reorderBusy || index === categoryProducts.length - 1}
                                  onClick={() => void handleMoveProduct(product.id, 1)}
                                >
                                  ↓
                                </button>
                              </div>
                            ) : null}
                            <button
                              type="button"
                              className="admin-slide-editor__delete"
                              onClick={() => requestDeleteProduct(product.id)}
                            >
                              Удалить товар
                            </button>
                          </div>
                        </header>
                        <label className="admin-field">
                          <span className="admin-field__label">Название</span>
                          <input
                            className="admin-field__input"
                            value={product.name}
                            onChange={(event) =>
                              stageProductChange(product.id, { name: event.target.value })
                            }
                          />
                        </label>
                        {!hasSizes ? (
                          <AdminProductQuantityField
                            value={quantity.value}
                            unit={quantity.unit}
                            onValueChange={(value) =>
                              stageQuantityChange(product.id, value, quantity.unit)
                            }
                            onUnitChange={(unit) =>
                              stageQuantityChange(product.id, quantity.value, unit)
                            }
                          />
                        ) : null}
                        <label className="admin-field admin-field--wide">
                          <span className="admin-field__label">Описание</span>
                          <textarea
                            className="admin-field__textarea"
                            rows={2}
                            value={product.description ?? ""}
                            onChange={(event) =>
                              stageProductChange(product.id, { description: event.target.value })
                            }
                          />
                        </label>
                        {!hasSizes ? (
                          <label className="admin-field">
                            <span className="admin-field__label">Цена, ₽</span>
                            <input
                              className="admin-field__input"
                              type="number"
                              min={0}
                              value={product.priceFrom ?? product.basePrice ?? 0}
                              onChange={(event) =>
                                stageProductChange(product.id, {
                                  priceFrom: Number(event.target.value) || 0,
                                })
                              }
                            />
                          </label>
                        ) : null}
                        <label className="admin-field admin-field--checkbox">
                          <input
                            type="checkbox"
                            checked={Boolean(product.hidden)}
                            onChange={(event) =>
                              stageProductChange(product.id, { hidden: event.target.checked })
                            }
                          />
                          Скрыть с сайта (не удаляя)
                        </label>
                        {activeCategory?.subcategories?.length ? (
                          <label className="admin-field">
                            <span className="admin-field__label">Подкатегория</span>
                            <select
                              className="admin-field__input"
                              value={
                                activeCategory.subcategories.some((s) => s.id === product.subcategoryId)
                                  ? product.subcategoryId
                                  : ""
                              }
                              onChange={(event) =>
                                stageProductChange(product.id, { subcategoryId: event.target.value })
                              }
                            >
                              <option value="">— без подкатегории (в конце раздела) —</option>
                              {activeCategory.subcategories.map((sub) => (
                                <option key={sub.id} value={sub.id}>
                                  {sub.name}
                                </option>
                              ))}
                            </select>
                          </label>
                        ) : null}

                        <div className="admin-menu-product__modifiers">
                          <button
                            type="button"
                            className="admin-menu-product__modifiers-head"
                            aria-expanded={expandedIikoFor.has(product.id)}
                            onClick={() => toggleIikoExpanded(product.id)}
                          >
                            <span className="admin-field__label">
                              Касса iiko
                              {(() => {
                                if (product.hidden) return " — товар скрыт";
                                const missing = countMissingIikoIds(product);
                                return missing > 0 ? ` — не заполнено: ${missing}` : " — привязано";
                              })()}
                            </span>
                            <span
                              className={`admin-menu-product__modifiers-chevron${
                                expandedIikoFor.has(product.id) ? " is-open" : ""
                              }`}
                              aria-hidden="true"
                            >
                              ▾
                            </span>
                          </button>

                          {expandedIikoFor.has(product.id) ? (
                            <div className="admin-menu-product__modifiers-body">
                              <p className="admin-field__hint">
                                Здесь — id самого блюда. id размеров и добавок задаются один раз в{" "}
                                <Link to="/admin/iiko">справочнике iiko</Link> и подставляются во все карточки.
                                Без id заказ с этим блюдом не уйдёт на кассу.
                              </p>
                              <label className="admin-field admin-field--wide">
                                <span className="admin-field__label">ID блюда</span>
                                <input
                                  className="admin-field__input"
                                  value={product.iikoProductId ?? ""}
                                  onChange={(event) =>
                                    stageProductChange(product.id, { iikoProductId: event.target.value })
                                  }
                                />
                                {iikoIdWarning(product.iikoProductId) ? (
                                  <span className="admin-field__hint admin-field__hint--warn">
                                    {iikoIdWarning(product.iikoProductId)}
                                  </span>
                                ) : null}
                              </label>

                              {(product.variantGroups ?? []).flatMap((group) =>
                                group.options.map((option) => (
                                  <div className="admin-menu-modifier__fields" key={`${group.id}:${option.id}`}>
                                    <div className="admin-field">
                                      <span className="admin-field__label">
                                        {group.name}: {option.name} — ID размера
                                      </span>
                                      <span className="admin-field__hint">
                                        {option.iikoSizeId || "не задан (справочник iiko)"}
                                      </span>
                                    </div>
                                    <label className="admin-field">
                                      <span className="admin-field__label">
                                        ID блюда для этого размера (если в iiko отдельная позиция)
                                      </span>
                                      <input
                                        className="admin-field__input"
                                        value={option.iikoProductId ?? ""}
                                        onChange={(event) =>
                                          stageVariantIikoId(
                                            product.id,
                                            option.id,
                                            "iikoProductId",
                                            event.target.value,
                                          )
                                        }
                                      />
                                      {iikoIdWarning(option.iikoProductId) ? (
                                        <span className="admin-field__hint admin-field__hint--warn">
                                          {iikoIdWarning(option.iikoProductId)}
                                        </span>
                                      ) : null}
                                    </label>
                                  </div>
                                )),
                              )}

                              {product.modifierGroups?.[0]?.modifiers.length ? (
                                <ul className="admin-iiko-readonly">
                                  {product.modifierGroups[0].modifiers.map((modifier) => (
                                    <li key={modifier.id}>
                                      Добавка «{modifier.name}»:{" "}
                                      <span className="admin-field__hint">
                                        {modifier.iikoProductId ||
                                          (isTempModifierId(modifier.id)
                                            ? "подставится при сохранении, если есть в справочнике"
                                            : "не задан (справочник iiko)")}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              ) : null}
                            </div>
                          ) : null}
                        </div>

                        <div className="admin-menu-product__modifiers">
                          <button
                            type="button"
                            className="admin-menu-product__modifiers-head"
                            aria-expanded={expandedSizesFor.has(product.id)}
                            onClick={() => toggleSizesExpanded(product.id)}
                          >
                            <span className="admin-field__label">
                              Размеры{sizeGroup?.options.length ? ` (${sizeGroup.options.length})` : ""}
                            </span>
                            <span
                              className={`admin-menu-product__modifiers-chevron${
                                expandedSizesFor.has(product.id) ? " is-open" : ""
                              }`}
                              aria-hidden="true"
                            >
                              ▾
                            </span>
                          </button>

                          {expandedSizesFor.has(product.id) ? (
                            <div className="admin-menu-product__modifiers-body">
                              {!hasSizes ? (
                                <p className="admin-menu-panel__empty">
                                  Размеров нет — цена и грамовка берутся из полей выше.
                                </p>
                              ) : (
                                <ul className="admin-menu-modifiers">
                                  {(sizeGroup?.options ?? []).map((option, optIndex) => {
                                    const optQuantity = readSizeOptionQuantity(option);
                                    const sizeOptionsCount = sizeGroup?.options.length ?? 0;
                                    // key по индексу, не по id: выбор в select-е (мини/стандарт/мега)
                                    // не гарантирует уникальность id между строками — с key={option.id}
                                    // два "мини" делили один DOM-узел, и радио "по умолчанию" у обеих
                                    // строк визуально включалось/выключалось синхронно.
                                    return (
                                      <li className="admin-menu-size-row" key={optIndex}>
                                        {sizeOptionsCount > 1 ? (
                                          <div className="admin-slide-editor__reorder">
                                            <button
                                              type="button"
                                              className="admin-slide-editor__reorder-btn"
                                              aria-label="Переместить размер выше"
                                              disabled={optIndex === 0}
                                              onClick={() => moveSizeOptionRow(product, optIndex, -1)}
                                            >
                                              ↑
                                            </button>
                                            <button
                                              type="button"
                                              className="admin-slide-editor__reorder-btn"
                                              aria-label="Переместить размер ниже"
                                              disabled={optIndex === sizeOptionsCount - 1}
                                              onClick={() => moveSizeOptionRow(product, optIndex, 1)}
                                            >
                                              ↓
                                            </button>
                                          </div>
                                        ) : null}
                                        <div className="admin-menu-modifier__fields">
                                          {!isSizeCategoryProduct(product) ? (
                                            <label className="admin-field">
                                              <span className="admin-field__label">Название варианта</span>
                                              <input
                                                className="admin-field__input"
                                                type="text"
                                                value={option.name}
                                                placeholder="Например: 5 шт"
                                                onChange={(event) =>
                                                  updateSizeOptionRow(product, optIndex, { name: event.target.value })
                                                }
                                              />
                                              <span className="admin-field__hint">
                                                Так вариант называется на кнопке выбора на сайте.
                                              </span>
                                            </label>
                                          ) : (
                                          <label className="admin-field">
                                            <span className="admin-field__label">Размер</span>
                                            <select
                                              className="admin-field__input"
                                              value={option.id}
                                              onChange={(event) => {
                                                const choice = sizeChoicesForProduct(product).find(
                                                  (c) => c.id === event.target.value,
                                                );
                                                if (!choice) return;
                                                updateSizeOptionRow(product, optIndex, {
                                                  id: choice.id,
                                                  name: choice.name,
                                                  iconKey: choice.id,
                                                });
                                              }}
                                            >
                                              {sizeChoicesForProduct(product).map((choice) => {
                                                // Один и тот же размер нельзя выбрать в двух строках сразу —
                                                // иначе на сайте оба варианта подсвечиваются как выбранные
                                                // одновременно (подбор по id), а цена берёт только первый.
                                                const usedElsewhere = (sizeGroup?.options ?? []).some(
                                                  (o, i) => i !== optIndex && o.id === choice.id,
                                                );
                                                return (
                                                  <option key={choice.id} value={choice.id} disabled={usedElsewhere}>
                                                    {choice.name}
                                                    {usedElsewhere ? " (уже выбран)" : ""}
                                                  </option>
                                                );
                                              })}
                                            </select>
                                            <span className="admin-field__hint">
                                              От выбора зависит, какая картинка размера подставится на сайте.
                                            </span>
                                          </label>
                                          )}
                                          <label className="admin-field">
                                            <span className="admin-field__label">Цена, ₽</span>
                                            <input
                                              className="admin-field__input"
                                              type="number"
                                              min={0}
                                              value={option.price}
                                              onChange={(event) =>
                                                updateSizeOptionRow(product, optIndex, {
                                                  price: Number(event.target.value) || 0,
                                                })
                                              }
                                            />
                                          </label>
                                          <AdminProductQuantityField
                                            label="Объём/вес"
                                            hint=""
                                            value={optQuantity.value}
                                            unit={optQuantity.unit}
                                            onValueChange={(value) =>
                                              updateSizeOptionRow(
                                                product,
                                                optIndex,
                                                buildQuantityPatch(value, optQuantity.unit),
                                              )
                                            }
                                            onUnitChange={(unit) =>
                                              updateSizeOptionRow(
                                                product,
                                                optIndex,
                                                buildQuantityPatch(optQuantity.value, unit),
                                              )
                                            }
                                          />
                                          <label className="admin-field admin-field--checkbox">
                                            <input
                                              type="radio"
                                              name={`size-default-${product.id}`}
                                              checked={Boolean(option.isDefault)}
                                              onChange={() => setDefaultSizeOptionRow(product, optIndex)}
                                            />
                                            По умолчанию
                                          </label>
                                          <button
                                            type="button"
                                            className="admin-slide-editor__delete"
                                            onClick={() => removeSizeOptionRow(product, optIndex)}
                                          >
                                            Удалить размер
                                          </button>
                                        </div>
                                      </li>
                                    );
                                  })}
                                </ul>
                              )}
                              <div className="admin-menu-product__size-actions">
                                <button
                                  type="button"
                                  className="admin-page__primary admin-page__primary--small"
                                  onClick={() => addSizeOptionRow(product)}
                                >
                                  + Размер
                                </button>
                              </div>
                            </div>
                          ) : null}
                        </div>

                        <div className="admin-menu-product__modifiers">
                          <button
                            type="button"
                            className="admin-menu-product__modifiers-head"
                            aria-expanded={expandedModifiersFor.has(product.id)}
                            onClick={() => toggleModifiersExpanded(product.id)}
                          >
                            <span className="admin-field__label">
                              Добавки
                              {product.modifierGroups?.[0]?.modifiers.length
                                ? ` (${product.modifierGroups[0].modifiers.length})`
                                : ""}
                            </span>
                            <span
                              className={`admin-menu-product__modifiers-chevron${
                                expandedModifiersFor.has(product.id) ? " is-open" : ""
                              }`}
                              aria-hidden="true"
                            >
                              ▾
                            </span>
                          </button>

                          {expandedModifiersFor.has(product.id) ? (
                            <div className="admin-menu-product__modifiers-body">
                              <button
                                type="button"
                                className="admin-page__primary admin-page__primary--small"
                                onClick={() => {
                                  setAddModifierFor((prev) => (prev === product.id ? null : product.id));
                                  setModifierDraft(EMPTY_MODIFIER_DRAFT);
                                }}
                              >
                                {addModifierFor === product.id ? "Отмена" : "+ Добавка"}
                              </button>

                              {!product.modifierGroups?.[0]?.modifiers.length && addModifierFor !== product.id ? (
                                <p className="admin-menu-panel__empty">Добавок нет — можно не создавать.</p>
                              ) : null}

                              {product.modifierGroups?.[0]?.modifiers.length ? (
                            <ul className="admin-menu-modifiers">
                              {(() => {
                                const modifiersList = product.modifierGroups[0].modifiers;
                                const hasTempModifiers = modifiersList.some((m) => isTempModifierId(m.id));
                                return modifiersList.map((modifier, modIndex) => {
                                const isTemp = isTempModifierId(modifier.id);
                                return (
                                <li
                                  className={`admin-menu-modifier${modifier.hidden ? " is-hidden" : ""}`}
                                  key={modifier.id}
                                >
                                  {isTemp ? (
                                    <div className="admin-menu-modifier__image-placeholder">
                                      Фото — после сохранения
                                    </div>
                                  ) : (
                                    <AdminImageUpload
                                      spec={CATALOG_IMAGE_SPECS.modifier}
                                      imageUrl={modifier.imageUrl}
                                      compact
                                      busy={busyKey === `img:mod:${modifier.id}`}
                                      onPick={(file) => void handleModifierImageUpload(product.id, modifier.id, file)}
                                    />
                                  )}
                                  <div className="admin-menu-modifier__fields">
                                    {!hasTempModifiers && modifiersList.length > 1 ? (
                                      <div className="admin-slide-editor__reorder">
                                        <button
                                          type="button"
                                          className="admin-slide-editor__reorder-btn"
                                          aria-label="Переместить добавку выше"
                                          disabled={modIndex === 0 || busyKey === `reorder-mod:${product.id}`}
                                          onClick={() => void handleMoveModifier(product.id, modifier.id, -1)}
                                        >
                                          ↑
                                        </button>
                                        <button
                                          type="button"
                                          className="admin-slide-editor__reorder-btn"
                                          aria-label="Переместить добавку ниже"
                                          disabled={
                                            modIndex === modifiersList.length - 1 ||
                                            busyKey === `reorder-mod:${product.id}`
                                          }
                                          onClick={() => void handleMoveModifier(product.id, modifier.id, 1)}
                                        >
                                          ↓
                                        </button>
                                      </div>
                                    ) : null}
                                    <label className="admin-field">
                                      <span className="admin-field__label">Название</span>
                                      <input
                                        className="admin-field__input"
                                        value={modifier.name}
                                        onChange={(event) =>
                                          stageModifierChange(product.id, modifier.id, { name: event.target.value })
                                        }
                                      />
                                    </label>
                                    <label className="admin-field admin-field--wide">
                                      <span className="admin-field__label">Описание</span>
                                      <textarea
                                        className="admin-field__textarea"
                                        rows={2}
                                        value={modifier.description ?? ""}
                                        onChange={(event) =>
                                          stageModifierChange(product.id, modifier.id, {
                                            description: event.target.value,
                                          })
                                        }
                                      />
                                    </label>
                                    <AdminProductQuantityField
                                      label="Объём/вес"
                                      hint=""
                                      value={readModifierQuantity(modifier).value}
                                      unit={readModifierQuantity(modifier).unit}
                                      onValueChange={(value) => {
                                        const unit = readModifierQuantity(modifier).unit;
                                        stageModifierChange(product.id, modifier.id, buildQuantityPatch(value, unit));
                                      }}
                                      onUnitChange={(unit) => {
                                        const { value } = readModifierQuantity(modifier);
                                        stageModifierChange(product.id, modifier.id, buildQuantityPatch(value, unit));
                                      }}
                                    />
                                    <label className="admin-field">
                                      <span className="admin-field__label">Цена добавки, ₽</span>
                                      <input
                                        className="admin-field__input"
                                        type="number"
                                        min={0}
                                        value={modifier.price}
                                        onChange={(event) =>
                                          stageModifierChange(product.id, modifier.id, {
                                            price: Number(event.target.value) || 0,
                                          })
                                        }
                                      />
                                    </label>
                                    <label className="admin-field admin-field--checkbox">
                                      <input
                                        type="checkbox"
                                        checked={Boolean(modifier.hidden)}
                                        onChange={(event) =>
                                          stageModifierChange(product.id, modifier.id, {
                                            hidden: event.target.checked,
                                          })
                                        }
                                      />
                                      Скрыть с сайта
                                    </label>
                                    <button
                                      type="button"
                                      className="admin-slide-editor__delete"
                                      onClick={() => removeModifierRow(product.id, modifier.id)}
                                    >
                                      Удалить добавку
                                    </button>
                                  </div>
                                </li>
                                );
                              });
                              })()}
                            </ul>
                          ) : null}

                          {addModifierFor === product.id ? (
                            <form
                              className="admin-menu-product-create"
                              onSubmit={(event) => {
                                event.preventDefault();
                                addDraftModifier(product.id);
                              }}
                            >
                              <label className="admin-field">
                                <span className="admin-field__label">Название</span>
                                <input
                                  className="admin-field__input"
                                  autoFocus
                                  value={modifierDraft.name}
                                  onChange={(event) =>
                                    setModifierDraft((draft) => ({ ...draft, name: event.target.value }))
                                  }
                                />
                              </label>
                              <label className="admin-field admin-field--wide">
                                <span className="admin-field__label">Описание</span>
                                <textarea
                                  className="admin-field__textarea"
                                  rows={2}
                                  value={modifierDraft.description}
                                  onChange={(event) =>
                                    setModifierDraft((draft) => ({ ...draft, description: event.target.value }))
                                  }
                                />
                              </label>
                              <AdminProductQuantityField
                                label="Объём/вес"
                                hint=""
                                value={modifierDraft.quantityValue}
                                unit={modifierDraft.quantityUnit}
                                onValueChange={(quantityValue) =>
                                  setModifierDraft((draft) => ({ ...draft, quantityValue }))
                                }
                                onUnitChange={(quantityUnit) =>
                                  setModifierDraft((draft) => ({ ...draft, quantityUnit }))
                                }
                              />
                              <label className="admin-field">
                                <span className="admin-field__label">Цена добавки, ₽</span>
                                <input
                                  className="admin-field__input"
                                  type="number"
                                  min={0}
                                  value={modifierDraft.price}
                                  onChange={(event) =>
                                    setModifierDraft((draft) => ({ ...draft, price: event.target.value }))
                                  }
                                />
                              </label>
                              <button type="submit" className="admin-page__primary">
                                Добавить добавку
                              </button>
                            </form>
                          ) : null}
                            </div>
                          ) : null}
                        </div>

                        <div className="admin-menu-product__modifiers">
                          <button
                            type="button"
                            className="admin-menu-product__modifiers-head"
                            aria-expanded={expandedRemovablesFor.has(product.id)}
                            onClick={() => toggleRemovablesExpanded(product.id)}
                          >
                            <span className="admin-field__label">
                              Убрать (что можно исключить из блюда)
                              {product.removableIngredients?.length
                                ? ` (${product.removableIngredients.length})`
                                : ""}
                            </span>
                            <span
                              className={`admin-menu-product__modifiers-chevron${
                                expandedRemovablesFor.has(product.id) ? " is-open" : ""
                              }`}
                              aria-hidden="true"
                            >
                              ▾
                            </span>
                          </button>

                          {expandedRemovablesFor.has(product.id) ? (
                            <div className="admin-menu-product__modifiers-body">
                              <button
                                type="button"
                                className="admin-page__primary admin-page__primary--small"
                                onClick={() => {
                                  setAddRemovableFor((prev) => (prev === product.id ? null : product.id));
                                  setRemovableDraftName("");
                                }}
                              >
                                {addRemovableFor === product.id ? "Отмена" : "+ Ингредиент"}
                              </button>

                              {!product.removableIngredients?.length && addRemovableFor !== product.id ? (
                                <p className="admin-menu-panel__empty">
                                  Убирать нечего — можно не создавать.
                                </p>
                              ) : null}

                              {product.removableIngredients?.length ? (
                                <ul className="admin-menu-removables">
                                  {(() => {
                                    const removablesList = product.removableIngredients;
                                    const hasTempRemovables = removablesList.some((r) => isTempRemovableId(r.id));
                                    return removablesList.map((item, itemIndex) => {
                                    const isTempItem = isTempRemovableId(item.id);
                                    return (
                                    <li
                                      className={`admin-menu-removable${item.hidden ? " is-hidden" : ""}`}
                                      key={item.id}
                                    >
                                      {isTempItem ? (
                                        <div className="admin-menu-modifier__image-placeholder">
                                          Фото — после сохранения
                                        </div>
                                      ) : (
                                        <AdminImageUpload
                                          spec={CATALOG_IMAGE_SPECS.removable}
                                          imageUrl={item.imageUrl}
                                          compact
                                          busy={busyKey === `img:rem:${item.id}`}
                                          onPick={(file) => void handleRemovableImageUpload(product.id, item.id, file)}
                                        />
                                      )}
                                      <div className="admin-menu-removable__fields">
                                        {!hasTempRemovables && removablesList.length > 1 ? (
                                          <div className="admin-slide-editor__reorder">
                                            <button
                                              type="button"
                                              className="admin-slide-editor__reorder-btn"
                                              aria-label="Переместить ингредиент выше"
                                              disabled={itemIndex === 0 || busyKey === `reorder-rem:${product.id}`}
                                              onClick={() => void handleMoveRemovable(product.id, item.id, -1)}
                                            >
                                              ↑
                                            </button>
                                            <button
                                              type="button"
                                              className="admin-slide-editor__reorder-btn"
                                              aria-label="Переместить ингредиент ниже"
                                              disabled={
                                                itemIndex === removablesList.length - 1 ||
                                                busyKey === `reorder-rem:${product.id}`
                                              }
                                              onClick={() => void handleMoveRemovable(product.id, item.id, 1)}
                                            >
                                              ↓
                                            </button>
                                          </div>
                                        ) : null}
                                        <input
                                          className="admin-field__input"
                                          value={item.name}
                                          onChange={(event) =>
                                            stageRemovableChange(product.id, item.id, { name: event.target.value })
                                          }
                                        />
                                        <label className="admin-field--checkbox admin-menu-removable__hide">
                                          <input
                                            type="checkbox"
                                            checked={Boolean(item.hidden)}
                                            onChange={(event) =>
                                              stageRemovableChange(product.id, item.id, {
                                                hidden: event.target.checked,
                                              })
                                            }
                                          />
                                          Скрыть
                                        </label>
                                        <button
                                          type="button"
                                          className="admin-slide-editor__delete"
                                          onClick={() => removeRemovableRow(product.id, item.id)}
                                        >
                                          Удалить
                                        </button>
                                      </div>
                                    </li>
                                    );
                                  });
                                  })()}
                                </ul>
                              ) : null}

                              {addRemovableFor === product.id ? (
                                <form
                                  className="admin-menu-removable-create"
                                  onSubmit={(event) => {
                                    event.preventDefault();
                                    addDraftRemovable(product.id);
                                  }}
                                >
                                  <input
                                    className="admin-field__input"
                                    autoFocus
                                    placeholder="Например: Лук"
                                    value={removableDraftName}
                                    onChange={(event) => setRemovableDraftName(event.target.value)}
                                  />
                                  <button type="submit" className="admin-page__primary">
                                    Добавить
                                  </button>
                                </form>
                              ) : null}
                            </div>
                          ) : null}
                        </div>

                        <span className="admin-menu-product__id">{product.id}</span>
                      </div>
                    </li>
                    );
                  })}
                </ul>
              )}
            </section>
          ) : null}
        </>
      ) : null}

      <AdminConfirmDialog
        open={deleteTarget != null}
        title={deleteTarget?.kind === "product" ? "Удалить товар?" : "Удалить категорию?"}
        message={
          deleteTarget
            ? deleteTarget.kind === "product"
              ? `Товар «${deleteTarget.name}» будет удалён без возможности восстановления.`
              : `Категория «${deleteTarget.name}» будет удалена без возможности восстановления.`
            : ""
        }
        busy={deleteTarget != null && busyKey === `delete:${deleteTarget.id}`}
        onCancel={() => {
          if (busyKey?.startsWith("delete:")) return;
          setDeleteTarget(null);
        }}
        onConfirm={() => void confirmDelete()}
      />

      <AdminSaveBar dirty={dirty} saving={saving} error={saveError} onSave={() => void handleSaveAll()} />
    </div>
  );
}
