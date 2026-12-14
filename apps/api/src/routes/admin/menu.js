import { Router } from "express";
import { readPriceSyncLog, syncPricesFromIiko } from "../../services/iiko-price-sync.js";
import multer from "multer";
import {
  createMenuCategory,
  createMenuProduct,
  createProductModifier,
  createProductRemovable,
  deleteMenuCategory,
  deleteMenuProduct,
  deleteProductModifier,
  deleteProductRemovable,
  getIikoDirectory,
  getMenuCatalog,
  getMenuCategory,
  getMenuProduct,
  reorderMenuProducts,
  reorderProductModifiers,
  reorderProductRemovables,
  saveCategoryImage,
  saveModifierImage,
  saveProductImage,
  saveRemovableImage,
  updateIikoDirectory,
  updateMenuCategory,
  updateMenuProduct,
  updateProductModifier,
  updateProductRemovable,
} from "../../services/menu-store.js";
import { loadIikoMenuIndex } from "../../services/iiko-menu-check.js";

export const adminMenuRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    if (!file.mimetype.startsWith("image/")) {
      cb(new Error("invalid_image_type"));
      return;
    }
    cb(null, true);
  },
});

adminMenuRouter.get("/", (_req, res) => {
  const catalog = getMenuCatalog();
  res.json(catalog);
});

/** Справочник id iiko: одна добавка/размер/группа — один id во всех карточках. */
adminMenuRouter.get("/iiko-directory", (_req, res) => {
  res.json(getIikoDirectory());
});

adminMenuRouter.put("/iiko-directory", (req, res) => {
  res.json(updateIikoDirectory(req.body ?? {}));
});

/** Сверка с iiko: только чтение меню iiko, ничего не меняет ни там, ни здесь. */
adminMenuRouter.get("/iiko-directory/verify", async (_req, res) => {
  try {
    res.json(await loadIikoMenuIndex());
  } catch (error) {
    res.json({ ok: false, error: "iiko_request_failed", details: String(error?.message ?? error).slice(0, 300) });
  }
});

/** Синхронизация цен с iiko (2026-12-14): журнал и ручной запуск. Автозапуск — cron (PHP на сервере). */
adminMenuRouter.get("/iiko-price-sync", (_req, res) => {
  res.json(readPriceSyncLog());
});

adminMenuRouter.post("/iiko-price-sync", async (_req, res) => {
  const result = await syncPricesFromIiko({ source: "admin" });
  res.json({ result, log: readPriceSyncLog() });
});

adminMenuRouter.post("/categories", (req, res) => {
  const category = createMenuCategory(req.body ?? {});
  res.status(201).json({ category });
});

adminMenuRouter.put("/categories/:id", (req, res) => {
  const category = updateMenuCategory(req.params.id, req.body ?? {});
  if (!category) {
    res.status(404).json({ error: "category_not_found" });
    return;
  }
  res.json({ category });
});

adminMenuRouter.delete("/categories/:id", (req, res) => {
  const result = deleteMenuCategory(req.params.id);
  if (result.error === "category_not_found") {
    res.status(404).json({ error: result.error });
    return;
  }
  if (result.error === "category_has_products") {
    res.status(409).json({ error: result.error });
    return;
  }
  res.json({ ok: true, category: result.category });
});

adminMenuRouter.post("/categories/:id/image", upload.single("file"), async (req, res, next) => {
  try {
    if (!req.file?.buffer) {
      res.status(400).json({ error: "file_required" });
      return;
    }
    if (!getMenuCategory(req.params.id)) {
      res.status(404).json({ error: "category_not_found" });
      return;
    }

    const result = await saveCategoryImage({ categoryId: req.params.id, buffer: req.file.buffer });
    if (!result) {
      res.status(404).json({ error: "category_not_found" });
      return;
    }
    res.json(result);
  } catch (err) {
    next(err);
  }
});

adminMenuRouter.post("/products", (req, res) => {
  const result = createMenuProduct(req.body ?? {});
  if (result.error === "category_not_found") {
    res.status(404).json({ error: result.error });
    return;
  }
  res.status(201).json({ product: result.product });
});

adminMenuRouter.put("/categories/:categoryId/products/reorder", (req, res) => {
  const order = req.body?.order;
  const products = reorderMenuProducts(req.params.categoryId, order);
  if (!products) {
    res.status(400).json({ error: "invalid_order" });
    return;
  }
  res.json({ products });
});

adminMenuRouter.put("/products/:id", (req, res) => {
  const product = updateMenuProduct(req.params.id, req.body ?? {});
  if (!product) {
    res.status(404).json({ error: "product_not_found" });
    return;
  }
  res.json({ product });
});

adminMenuRouter.delete("/products/:id", (req, res) => {
  const result = deleteMenuProduct(req.params.id);
  if (result.error === "product_not_found") {
    res.status(404).json({ error: result.error });
    return;
  }
  res.json({ ok: true, product: result.product });
});

adminMenuRouter.post("/products/:id/image", upload.single("file"), async (req, res, next) => {
  try {
    if (!req.file?.buffer) {
      res.status(400).json({ error: "file_required" });
      return;
    }
    if (!getMenuProduct(req.params.id)) {
      res.status(404).json({ error: "product_not_found" });
      return;
    }

    const result = await saveProductImage({ productId: req.params.id, buffer: req.file.buffer });
    if (!result) {
      res.status(404).json({ error: "product_not_found" });
      return;
    }
    res.json(result);
  } catch (err) {
    next(err);
  }
});

adminMenuRouter.post("/products/:id/modifiers", (req, res) => {
  const result = createProductModifier(req.params.id, req.body ?? {});
  if (!result) {
    res.status(404).json({ error: "product_not_found" });
    return;
  }
  res.status(201).json(result);
});

// Регистрируем ДО /modifiers/:modifierId — иначе Express принял бы "reorder" за id добавки.
adminMenuRouter.put("/products/:id/modifiers/reorder", (req, res) => {
  const order = req.body?.order;
  const result = reorderProductModifiers(req.params.id, order);
  if (!result) {
    res.status(400).json({ error: "invalid_order" });
    return;
  }
  res.json(result);
});

adminMenuRouter.put("/products/:id/modifiers/:modifierId", (req, res) => {
  const result = updateProductModifier(req.params.id, req.params.modifierId, req.body ?? {});
  if (!result) {
    res.status(404).json({ error: "modifier_not_found" });
    return;
  }
  res.json(result);
});

adminMenuRouter.delete("/products/:id/modifiers/:modifierId", (req, res) => {
  const result = deleteProductModifier(req.params.id, req.params.modifierId);
  if (!result) {
    res.status(404).json({ error: "modifier_not_found" });
    return;
  }
  res.json({ ok: true, product: result.product });
});

adminMenuRouter.post(
  "/products/:id/modifiers/:modifierId/image",
  upload.single("file"),
  async (req, res, next) => {
    try {
      if (!req.file?.buffer) {
        res.status(400).json({ error: "file_required" });
        return;
      }

      const result = await saveModifierImage({
        productId: req.params.id,
        modifierId: req.params.modifierId,
        buffer: req.file.buffer,
      });
      if (!result) {
        res.status(404).json({ error: "modifier_not_found" });
        return;
      }
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

adminMenuRouter.post("/products/:id/removables", (req, res) => {
  const result = createProductRemovable(req.params.id, req.body ?? {});
  if (!result) {
    res.status(404).json({ error: "product_not_found" });
    return;
  }
  res.status(201).json(result);
});

// Регистрируем ДО /removables/:itemId — иначе Express принял бы "reorder" за id ингредиента.
adminMenuRouter.put("/products/:id/removables/reorder", (req, res) => {
  const order = req.body?.order;
  const result = reorderProductRemovables(req.params.id, order);
  if (!result) {
    res.status(400).json({ error: "invalid_order" });
    return;
  }
  res.json(result);
});

adminMenuRouter.put("/products/:id/removables/:itemId", (req, res) => {
  const result = updateProductRemovable(req.params.id, req.params.itemId, req.body ?? {});
  if (!result) {
    res.status(404).json({ error: "removable_not_found" });
    return;
  }
  res.json(result);
});

adminMenuRouter.delete("/products/:id/removables/:itemId", (req, res) => {
  const result = deleteProductRemovable(req.params.id, req.params.itemId);
  if (!result) {
    res.status(404).json({ error: "removable_not_found" });
    return;
  }
  res.json({ ok: true, product: result.product });
});

adminMenuRouter.post(
  "/products/:id/removables/:itemId/image",
  upload.single("file"),
  async (req, res, next) => {
    try {
      if (!req.file?.buffer) {
        res.status(400).json({ error: "file_required" });
        return;
      }

      const result = await saveRemovableImage({
        productId: req.params.id,
        itemId: req.params.itemId,
        buffer: req.file.buffer,
      });
      if (!result) {
        res.status(404).json({ error: "removable_not_found" });
        return;
      }
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);
