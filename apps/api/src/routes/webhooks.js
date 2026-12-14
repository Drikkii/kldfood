import { Router } from "express";
import { config } from "../config.js";
import { getOrder, saveOrder, transitionOrder } from "../services/order-store.js";
import { handleYooKassaPaymentSucceeded } from "../services/payment-handler.js";
import { OrderStatus } from "../domain/order-status.js";

export const webhooksRouter = Router();

/**
 * ЮKassa → только здесь отправляем заказ на кассу iiko (после проверок).
 * Всегда 200 на известные события, чтобы не было бесконечных ретраев с дублями.
 */
webhooksRouter.post("/yookassa", async (req, res, next) => {
  try {
    const event = req.body?.event;
    const payment = req.body?.object;

    if (event === "payment.succeeded" && payment) {
      const result = await handleYooKassaPaymentSucceeded(payment);
      console.log("[yookassa webhook]", result);
    }

    res.sendStatus(200);
  } catch (err) {
    next(err);
  }
});

/**
 * Вебхуки iiko (настраиваются через /api/1/webhooks/update_settings с нашим authToken).
 * Только обновляют статус уже отправленного заказа — новый заказ здесь не создаётся.
 * iiko шлёт массив событий; id заказа в iiko = наш order.id.
 */
webhooksRouter.post("/iiko", (req, res) => {
  const expected = config.iiko.webhookAuthToken;
  const received = String(req.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!expected || received !== expected) {
    res.sendStatus(401);
    return;
  }

  const events = Array.isArray(req.body) ? req.body : [req.body];
  for (const event of events) {
    const info = event?.eventInfo ?? {};
    const order = info.id ? getOrder(String(info.id)) : null;

    if (event?.eventType === "DeliveryOrderUpdate" && order) {
      if (info.creationStatus === "Success" && order.status === OrderStatus.POS_SUBMITTED) {
        transitionOrder(order.id, OrderStatus.POS_SUBMITTED, OrderStatus.POS_ACCEPTED, {
          posAcceptedAt: new Date().toISOString(),
        });
      }
      if (info.creationStatus === "Error") {
        transitionOrder(order.id, [OrderStatus.POS_SUBMITTED, OrderStatus.POS_ACCEPTED], OrderStatus.POS_FAILED, {
          posLastError: JSON.stringify(info.errorInfo ?? {}),
        });
      }
      // Ход готовки (CookingStarted, Closed…) — для страницы статуса заказа.
      const kitchenStatus = info.order?.status;
      if (kitchenStatus) {
        const current = getOrder(order.id);
        saveOrder({ ...current, posKitchenStatus: kitchenStatus, updatedAt: new Date().toISOString() });
      }
    }

    if (event?.eventType === "DeliveryOrderError" && order) {
      transitionOrder(order.id, [OrderStatus.POS_SUBMITTED, OrderStatus.POS_ACCEPTED], OrderStatus.POS_FAILED, {
        posLastError: JSON.stringify(info.errorInfo ?? info),
      });
    }

    console.log("[iiko webhook]", event?.eventType, info.id ?? "", info.creationStatus ?? "");
  }

  res.sendStatus(200);
});
