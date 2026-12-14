/**
 * Проверка доступа к iiko: токен → организации → терминалы → типы оплаты → внешние меню.
 * Запуск (из корня репозитория): npm run iiko:check -w @kldfood/api
 * Ничего не создаёт и не меняет в iiko, только читает.
 */
// Ключи берём и из apps/api/.env, и из .env в корне репозитория (там их держит Павел).
import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
dotenv.config({ path: fileURLToPath(new URL("../../../.env", import.meta.url)), quiet: true });
const { iikoRequest, isIikoConfigured } = await import("../src/services/iiko-client.js");

if (!isIikoConfigured()) {
  console.error("Не задан IIKO_API_LOGIN (или IIKO_APP_ID + IIKO_CLIENT_SECRET + IIKO_API_KEY) в .env");
  process.exit(1);
}

function section(title) {
  console.log(`\n=== ${title} ===`);
}

try {
  const { organizations } = await iikoRequest("/api/1/organizations", {
    returnAdditionalInfo: false,
    includeDisabled: false,
  });
  section(`Организации (${organizations.length})`);
  for (const org of organizations) console.log(`${org.id}  ${org.name}`);

  const organizationIds = organizations.map((org) => org.id);
  if (organizationIds.length === 0) {
    console.log("\nAPI-ключ не привязан ни к одной организации — попросите заказчика привязать точки.");
    process.exit(0);
  }

  const { terminalGroups } = await iikoRequest("/api/1/terminal_groups", { organizationIds });
  section("Группы терминалов");
  for (const group of terminalGroups) {
    for (const item of group.items ?? []) {
      console.log(`org ${group.organizationId}  terminalGroup ${item.id}  ${item.name}`);
    }
  }

  const { paymentTypes } = await iikoRequest("/api/1/payment_types", { organizationIds });
  section("Типы оплаты");
  for (const type of paymentTypes) {
    console.log(
      `${type.id}  ${type.name}  kind=${type.paymentTypeKind}  processing=${type.paymentProcessingType}  fiscal=${type.printCheque}`,
    );
  }

  const menus = await iikoRequest("/api/2/menu", {});
  section("Внешние меню");
  for (const menu of menus.externalMenus ?? []) console.log(`${menu.id}  ${menu.name}`);
  section("Ценовые категории");
  for (const category of menus.priceCategories ?? []) console.log(`${category.id}  ${category.name}`);

  // Номенклатура первой организации: блюда с размерами, ценами и id — для сверки с меню сайта.
  // Полный ответ сохраняется в «код/iiko-выгрузка/» (вне git), в консоль — краткий список.
  // /api/1/nomenclature iiko отключил (410) — меню только через внешнее меню: /api/menu/v3/by_id.
  // Внешнее меню привязывается к интеграции в iikoWeb (Администрирование → Cloud Api → интеграция → «Внешнее меню»).
  const externalMenus = menus.externalMenus ?? [];
  if (externalMenus.length === 0) {
    console.log(
      "\nМеню с ценами недоступно: к интеграции не привязано ни одного внешнего меню" +
        " (iikoWeb → Администрирование → Cloud Api → интеграция сайта → «Внешнее меню»).",
    );
  }
  const { mkdirSync, writeFileSync } = await import("node:fs");
  const outDir = fileURLToPath(new URL("../../../../iiko-выгрузка/", import.meta.url));
  for (const ext of externalMenus) {
    const menu = await iikoRequest(
      "/api/menu/v3/by_id",
      { externalMenuId: String(ext.id), organizationId: organizationIds[0] },
      { timeoutSec: 45 },
    );
    mkdirSync(outDir, { recursive: true });
    const outFile = `${outDir}menu-${ext.id}-${new Date().toISOString().slice(0, 10)}.json`;
    writeFileSync(outFile, JSON.stringify(menu, null, 2));
    section(`Меню «${ext.name}»`);
    for (const group of menu.itemCategories ?? menu.itemsGroups ?? []) {
      for (const item of group.items ?? []) {
        const prices = (item.itemSizes ?? item.sizePrices ?? [])
          .map((s) => {
            const price = s.prices?.[0]?.price ?? s.price ?? "?";
            return `${s.sizeName || s.sizeCode || "—"}: ${price}`;
          })
          .join(", ");
        console.log(`${item.itemId ?? item.productId ?? item.id}  [${group.name}] ${item.name}  |  ${prices}`);
      }
    }
    console.log(`Полная выгрузка: ${outFile}`);
  }

  console.log("\nДоступ к iiko работает.");
} catch (error) {
  console.error(`\nОшибка: ${error.message}`);
  process.exit(1);
}
