/**
 * Клиент iikoCloud API (https://api.iiko.help/docs/api-reference/).
 * Токен живёт 1 час, refresh-токена нет — кешируем и обновляем заранее.
 */

import { config } from "../config.js";

/** Обновляем токен за минуту до истечения. */
const REFRESH_MARGIN_MS = 60_000;

let cachedToken = null;
let cachedUntil = 0;
let pendingLogin = null;

/** Новая схема v2: appId + clientSecret + apiKey. */
function hasV2Credentials() {
  const { appId, clientSecret, apiKey } = config.iiko;
  return Boolean(appId && clientSecret && apiKey);
}

/** v2 или классический api-логин (IIKO_API_LOGIN). */
export function isIikoConfigured() {
  return hasV2Credentials() || Boolean(config.iiko.apiLogin);
}

function jwtExpiryMs(token) {
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
    return typeof payload.exp === "number" ? payload.exp * 1000 : 0;
  } catch {
    return 0;
  }
}

async function login() {
  const { apiUrl, appId, clientSecret, apiKey, apiLogin } = config.iiko;
  const v2 = hasV2Credentials();
  const response = await fetch(`${apiUrl}${v2 ? "/api/v2/access_token" : "/api/1/access_token"}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(v2 ? { appId, clientSecret, apiKey } : { apiLogin }),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`iiko auth failed: ${response.status} ${text}`);
  }
  const { token } = JSON.parse(text);
  cachedToken = token;
  // Если exp не прочитался — считаем, что токен прожил хотя бы 50 минут.
  cachedUntil = (jwtExpiryMs(token) || Date.now() + 50 * 60_000) - REFRESH_MARGIN_MS;
  return token;
}

export async function getIikoToken() {
  if (cachedToken && Date.now() < cachedUntil) return cachedToken;
  // Параллельные запросы ждут один и тот же login, а не плодят свои.
  pendingLogin ??= login().finally(() => {
    pendingLogin = null;
  });
  return pendingLogin;
}

/**
 * POST к методу iiko. При 401 один раз перелогиниваемся и повторяем.
 * @param {string} path — например "/api/1/organizations"
 * @param {object} [body]
 * @param {{ timeoutSec?: number }} [options]
 */
export async function iikoRequest(path, body = {}, { timeoutSec = 15 } = {}) {
  if (!isIikoConfigured()) {
    throw new Error("iiko not configured: set IIKO_API_LOGIN (or IIKO_APP_ID, IIKO_CLIENT_SECRET, IIKO_API_KEY)");
  }

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const token = await getIikoToken();
    const response = await fetch(`${config.iiko.apiUrl}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        Timeout: String(timeoutSec),
      },
      body: JSON.stringify(body),
    });

    if (response.status === 401 && attempt === 0) {
      cachedToken = null;
      continue;
    }

    const text = await response.text();
    if (!response.ok) {
      throw new Error(`iiko ${path} failed: ${response.status} ${text}`);
    }
    return text ? JSON.parse(text) : {};
  }
  throw new Error(`iiko ${path} failed: unauthorized`);
}
