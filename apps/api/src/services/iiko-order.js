/**
 * Отправка заказа в iiko ровно один раз: order.id = id заказа в iiko (UUID),
 * повторная отправка с тем же id не создаёт дубль на кассе.
 * Формат запроса — POST /api/1/deliveries/create (docs/IIKO-API.md, раздел 4).
 */

import { config } from "../config.js";
import { iikoRequest, isIikoConfigured } from "./iiko-client.js";

/**
 * Телефон для iiko: "+" и не меньше 8 цифр. Российские 8XXXXXXXXXX / 10 цифр → +7.
 * @param {string | undefined} raw
 */
export function normalizePhone(raw) {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("8")) return `+7${digits.slice(1)}`;
  if (digits.length === 10) return `+7${digits}`;
  if (digits.length >= 8) return `+${digits}`;
  return null;
}

/**
 * Чего не хватает в сопоставлении каталога/точки с iiko — чтобы не отправлять
 * заказ с пустыми id (iiko его отклонит, а кухня ничего не увидит).
 * @param {object} order
 */
export function findMissingIikoMapping(order) {
  const missing = [];
  if (!order.iikoOrganizationId) missing.push(`location ${order.locationId}: iikoOrganizationId`);
  if (!order.iikoTerminalGroupId) missing.push(`location ${order.locationId}: iikoTerminalGroupId`);
  if (order.paidAt && !config.iiko.onlinePaymentTypeId) missing.push("IIKO_ONLINE_PAYMENT_TYPE_ID");

  for (const line of order.validatedLines ?? []) {
    const item = line.posItem;
    if (!item?.iikoProductId) missing.push(`product ${line.productId}: iikoProductId`);
    if (line.selections?.length && !item?.iikoSizeId) {
      missing.push(`product ${line.productId}: iikoSizeId (${line.selections.at(-1).optionId})`);
    }
    for (const mod of item?.modifiers ?? []) {
      if (!mod.iikoProductId) missing.push(`modifier ${mod.modifierId}: iikoProductId`);
    }
  }
  return missing;
}

/**
 * Тело запроса deliveries/create. Чистая функция — удобно проверять без iiko.
 * @param {object} order — заказ после повторной валидации
 */
export function buildIikoDeliveryRequest(order) {
  const items = (order.validatedLines ?? []).map((line) => {
    const item = line.posItem;
    const excluded = line.excludedIngredientNames ?? [];
    return {
      type: "Product",
      productId: item.iikoProductId,
      ...(item.iikoSizeId ? { productSizeId: item.iikoSizeId } : {}),
      amount: item.amount,
      price: item.iikoPriceOnModifier ? 0 : item.price,
      modifiers: [
        ...item.modifiers.map((mod) => ({
          productId: mod.iikoProductId,
          ...(mod.iikoGroupId ? { productGroupId: mod.iikoGroupId } : {}),
          amount: mod.amount,
          price: mod.price,
        })),
        // Обязательная группа iiko, из которой покупатель ничего не выбрал, — значение по умолчанию.
        ...(item.iikoDefaultModifiers ?? [])
          .filter((d) => !item.modifiers.some((mod) => mod.iikoGroupId === d.groupId))
          .map((d) => ({ productId: d.productId, productGroupId: d.groupId, amount: 1, price: item.iikoPriceOnModifier ? item.price : 0 })),
      ],
      // «Убрать ингредиент» пока передаём комментарием к позиции.
      ...(excluded.length ? { comment: `Без: ${excluded.join(", ")}` } : {}),
    };
  });

  const payments = order.paidAt
    ? [
        {
          paymentTypeKind: "External",
          paymentTypeId: config.iiko.onlinePaymentTypeId,
          sum: order.amountRub,
          isProcessedExternally: true,
          isFiscalizedExternally: config.iiko.fiscalizedExternally,
        },
      ]
    : [];

  return {
    organizationId: order.iikoOrganizationId,
    terminalGroupId: order.iikoTerminalGroupId,
    createOrderSettings: { checkStopList: true, transportToFrontTimeout: 60 },
    order: {
      id: order.id,
      externalNumber: order.id.slice(0, 8),
      orderServiceType: order.fulfillment === "pickup" ? "DeliveryByClient" : "DeliveryByCourier",
      phone: normalizePhone(order.customer?.phone),
      customer: { type: "one-time", name: order.customer?.name?.trim() || "Гость" },
      comment: order.comment || undefined,
      items,
      payments,
    },
  };
}

/**
 * @param {object} order — заказ после повторной валидации
 * @returns {Promise<object>} результат для order.posResult
 */
export async function submitOrderToIikoOnce(order) {
  if (order.posSubmittedAt && order.posResult && !order.posLastError) {
    return order.posResult;
  }

  const missing = isIikoConfigured() ? findMissingIikoMapping(order) : ["IIKO_APP_ID/IIKO_CLIENT_SECRET/IIKO_API_KEY"];
  if (missing.length > 0) {
    return {
      stub: true,
      message: "iiko not configured; order NOT sent to kitchen",
      missing,
      request: buildIikoDeliveryRequest(order),
    };
  }

  if (order.fulfillment === "delivery") {
    // Адрес доставки (deliveryPoint) требует улиц из справочника iiko — делаем после самовывоза.
    throw new Error("iiko delivery orders are not implemented yet (pickup only)");
  }

  const body = buildIikoDeliveryRequest(order);
  if (!body.order.phone) {
    throw new Error("invalid_phone_for_iiko");
  }

  const response = await iikoRequest("/api/1/deliveries/create", body, { timeoutSec: 30 });
  const info = response.orderInfo ?? {};
  if (info.creationStatus === "Error") {
    throw new Error(`iiko creation error: ${JSON.stringify(info.errorInfo ?? {})}`);
  }
  return {
    correlationId: response.correlationId,
    iikoOrderId: info.id,
    creationStatus: info.creationStatus,
  };
}
