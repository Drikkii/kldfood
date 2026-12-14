/**
 * Синхронизация цен сайта с iiko (2026-12-14).
 * Берёт внешнее меню iiko «сайт» (только чтение) и переносит в меню сайта ТОЛЬКО цены
 * у позиций, привязанных к iiko: размеры (iikoSizeId), блюда без размеров, добавки.
 * Названия, фото, видимость, состав — не трогает. Соусы с ценой «на вкусе» (iikoPriceOnModifier)
 * пропускаются: в iiko у них цена на модификаторе вкуса, на сайте — на самом соусе.
 * Перед записью — бэкап меню в data/_backup-menu/, изменения — в журнал data/price-sync-log.json.
 * Та же логика в PHP: apps/api-php/lib/price-sync.php.
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { menuSeedDataPath } from "../paths.js";
import { loadIikoMenuIndex } from "./iiko-menu-check.js";

const LOG_LIMIT = 300;
const BACKUP_KEEP = 30;

const dataDir = () => dirname(menuSeedDataPath);
const logPath = () => join(dataDir(), "price-sync-log.json");

const validPrice = (v, allowZero) => typeof v === "number" && Number.isFinite(v) && (allowZero ? v >= 0 : v > 0);

/**
 * Применяет цены из индекса меню iiko к товарам сайта. Чистая функция — ничего не пишет.
 * @returns {{ products: object[], changes: object[], skipped: object[] }}
 */
export function applyIikoPrices(products, menu) {
  const changes = [];
  const skipped = [];
  const items = menu.items ?? {};
  const mods = menu.modifiers ?? {};

  const next = products.map((product) => {
    let p = product;
    const item = p.iikoProductId ? items[p.iikoProductId] : undefined;
    const note = (what, from, to) =>
      changes.push({ productId: p.id, product: p.name, what, from: from ?? null, to });

    // 1) Размеры: у варианта свой sizeId (и, редко, свой id блюда).
    let groupsChanged = false;
    const groups = (p.variantGroups ?? []).map((group) => {
      let groupChanged = false;
      const options = (group.options ?? []).map((option) => {
        const optItem = option.iikoProductId ? items[option.iikoProductId] : item;
        if (!optItem) return option;
        let size;
        if (option.iikoSizeId) size = optItem.sizes.find((s) => s.sizeId === option.iikoSizeId);
        else if (option.iikoProductId && optItem.sizes.length === 1) size = optItem.sizes[0];
        if (!size) return option;
        if (!validPrice(size.price, false)) {
          skipped.push({ productId: p.id, product: p.name, what: option.name, reason: "в iiko нет цены" });
          return option;
        }
        if (size.price === option.price) return option;
        note(option.name, option.price, size.price);
        groupChanged = true;
        return { ...option, price: size.price };
      });
      if (!groupChanged) return group;
      groupsChanged = true;
      return { ...group, options };
    });
    if (groupsChanged) {
      const prices = groups.flatMap((g) => g.options).map((o) => o.price).filter((x) => validPrice(x, false));
      const def = groups.flatMap((g) => g.options).find((o) => o.isDefault) ?? groups[0]?.options?.[0];
      p = {
        ...p,
        variantGroups: groups,
        ...(p.priceFrom != null && prices.length ? { priceFrom: Math.min(...prices) } : {}),
        ...(p.basePrice != null && def?.price != null ? { basePrice: def.price } : {}),
      };
    }

    // 2) Блюдо без размеров: у блюда в iiko одна цена.
    const hasSizes = (p.variantGroups ?? []).some((g) => (g.options ?? []).length > 0);
    if (item && !hasSizes && !p.iikoPriceOnModifier && item.sizes.length === 1) {
      const price = item.sizes[0].price;
      const current = p.basePrice ?? p.priceFrom;
      if (!validPrice(price, false)) {
        skipped.push({ productId: p.id, product: p.name, what: "цена", reason: "в iiko нет цены" });
      } else if (price !== current) {
        note("цена", current, price);
        p = { ...p, basePrice: price, ...(p.priceFrom != null ? { priceFrom: price } : {}) };
      }
    }

    // 3) Добавки: только те, что в iiko реально есть у этого блюда.
    if (item && !p.iikoPriceOnModifier) {
      const allowed = new Set(item.modifierGroups.flatMap((g) => g.modifierIds));
      let modsChanged = false;
      const modifierGroups = (p.modifierGroups ?? []).map((group) => {
        let changed = false;
        const modifiers = (group.modifiers ?? []).map((m) => {
          if (!m.iikoProductId || !allowed.has(m.iikoProductId)) return m;
          const price = mods[m.iikoProductId]?.price;
          if (!validPrice(price, true)) return m;
          if (price === m.price) return m;
          note(`добавка «${m.name}»`, m.price, price);
          changed = true;
          return { ...m, price };
        });
        if (!changed) return group;
        modsChanged = true;
        return { ...group, modifiers };
      });
      if (modsChanged) p = { ...p, modifierGroups };
    }
    return p;
  });

  return { products: next, changes, skipped };
}

export function readPriceSyncLog() {
  try {
    return JSON.parse(readFileSync(logPath(), "utf8"));
  } catch {
    return { lastRun: null, entries: [] };
  }
}

function writePriceSyncLog(log) {
  const tmp = `${logPath()}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(log, null, 2)}\n`, "utf8");
  renameSync(tmp, logPath());
}

function backupMenu(raw) {
  const dir = join(dataDir(), "_backup-menu");
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  writeFileSync(join(dir, `menu-before-price-sync-${stamp}.json`), raw, "utf8");
  const old = readdirSync(dir).filter((f) => f.startsWith("menu-before-price-sync-")).sort();
  // Старые бэкапы не удаляем — переносим в подпапку «старые» (правило проекта: ничего не удалять).
  if (old.length > BACKUP_KEEP) {
    const archive = join(dir, "старые");
    if (!existsSync(archive)) mkdirSync(archive);
    for (const f of old.slice(0, old.length - BACKUP_KEEP)) renameSync(join(dir, f), join(archive, f));
  }
}

/**
 * Полный прогон: iiko → цены сайта. source — "cron" | "admin".
 * @returns {Promise<{ ok: boolean, error?: string, changes?: object[], skipped?: object[], at: string }>}
 */
export async function syncPricesFromIiko({ source = "admin", dryRun = false } = {}) {
  const at = new Date().toISOString();
  const log = readPriceSyncLog();
  let menu;
  try {
    menu = await loadIikoMenuIndex();
  } catch (err) {
    menu = { ok: false, error: "iiko_request_failed", details: String(err?.message ?? err).slice(0, 300) };
  }
  if (!menu.ok) {
    if (!dryRun) writePriceSyncLog({ ...log, lastRun: { at, source, ok: false, error: menu.error } });
    return { ok: false, error: menu.error, at };
  }
  const raw = readFileSync(menuSeedDataPath, "utf8");
  const store = JSON.parse(raw);
  const result = applyIikoPrices(store.products, menu);
  if (!dryRun && result.changes.length > 0) {
    backupMenu(raw);
    store.products = result.products;
    writeFileSync(menuSeedDataPath, `${JSON.stringify(store, null, 2)}\n`, "utf8");
  }
  if (!dryRun) {
    const entries = result.changes.length
      ? [{ at, source, changes: result.changes }, ...log.entries].slice(0, LOG_LIMIT)
      : log.entries;
    writePriceSyncLog({
      lastRun: { at, source, ok: true, changed: result.changes.length, skipped: result.skipped.length, menuName: menu.menuName },
      entries,
    });
  }
  return { ok: true, at, menuName: menu.menuName, changes: result.changes, skipped: result.skipped };
}
