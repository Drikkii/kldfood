import "dotenv/config";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

// Локальная разработка (2026-12-13): ключи iiko лежат в .env в корне репозитория (как у npm run iiko:check).
// Берём оттуда только IIKO_* и только если они ещё не заданы (apps/api/.env или окружение сервера главнее).
{
  const rootEnv = fileURLToPath(new URL("../../../.env", import.meta.url));
  if (!process.env.KLDFOOD_ROOT && existsSync(rootEnv)) {
    const parsed = dotenv.parse(readFileSync(rootEnv));
    for (const [key, value] of Object.entries(parsed)) {
      if (key.startsWith("IIKO_") && !process.env[key]) process.env[key] = value;
    }
  }
}

const requiredInProduction = [];

export const config = {
  port: Number(process.env.PORT ?? 3001),
  nodeEnv: process.env.NODE_ENV ?? "development",
  publicApiUrl: process.env.PUBLIC_API_URL ?? `http://localhost:${process.env.PORT ?? 3001}`,
  webOrigin: process.env.WEB_ORIGIN ?? "http://localhost:5173",
  databaseUrl: process.env.DATABASE_URL ?? "",
  yookassa: {
    shopId: process.env.YOOKASSA_SHOP_ID ?? "",
    secretKey: process.env.YOOKASSA_SECRET_KEY ?? "",
    returnUrl: process.env.YOOKASSA_RETURN_URL ?? "",
  },
  iiko: {
    apiUrl: (process.env.IIKO_API_URL ?? "https://api-ru.iiko.services").replace(/\/$/, ""),
    appId: process.env.IIKO_APP_ID ?? "",
    clientSecret: process.env.IIKO_CLIENT_SECRET ?? "",
    apiKey: process.env.IIKO_API_KEY ?? "",
    // Классический api-логин из iikoWeb → Администрирование → Cloud Api → Интеграции (2026-12-13).
    // Используется, если не заданы appId + clientSecret + apiKey (новая схема v2).
    apiLogin: process.env.IIKO_API_LOGIN ?? "",
    // Токен, который iiko присылает в заголовке Authorization вебхука (задаём сами).
    webhookAuthToken: process.env.IIKO_WEBHOOK_AUTH_TOKEN ?? "",
    // Тип оплаты в iiko для онлайн-оплаты на сайте (id из /api/1/payment_types).
    onlinePaymentTypeId: process.env.IIKO_ONLINE_PAYMENT_TYPE_ID ?? "",
    // true — чек пробивает платёжная система (ЮKassa), касса iiko чек не печатает.
    fiscalizedExternally: process.env.IIKO_FISCALIZED_EXTERNALLY === "true",
    // Внешнее меню iiko для сверки справочника; пусто — меню «сайт» или первое привязанное.
    externalMenuId: process.env.IIKO_EXTERNAL_MENU_ID ?? "",
  },
  admin: {
    // Без ADMIN_JWT_SECRET в .env секрет генерируется на старте процесса —
    // все сессии инвалидируются при перезапуске API, это ожидаемо.
    jwtSecret: process.env.ADMIN_JWT_SECRET?.trim() || randomBytes(32).toString("hex"),
    cookieSecure: isHttpsWebOrigin(),
  },
};

function isHttpsWebOrigin() {
  return (process.env.WEB_ORIGIN ?? "").trim().startsWith("https://");
}

export function assertProductionConfig() {
  if (config.nodeEnv !== "production") return;
  for (const key of requiredInProduction) {
    if (!process.env[key]) {
      throw new Error(`Missing required env: ${key}`);
    }
  }
}
