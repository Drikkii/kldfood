/** @readonly */
export const OrderStatus = {
  AWAITING_PAYMENT: "awaiting_payment",
  PAID: "paid",
  PAID_CART_INVALID: "paid_cart_invalid",
  /** Блокировка на время вызова кассы (iiko). */
  POS_SUBMITTING: "pos_submitting",
  /** Заказ передан в iiko, ждём подтверждения создания. */
  POS_SUBMITTED: "pos_submitted",
  /** iiko подтвердила: заказ создан на кассе точки. */
  POS_ACCEPTED: "pos_accepted",
  /** Ошибка передачи/создания в iiko — повтор возможен только из этого статуса. */
  POS_FAILED: "pos_failed",
  CANCELLED: "cancelled",
};

/** Статусы, при которых повторная отправка на кассу запрещена (уже ушло или принято). */
export const POS_TERMINAL_OR_SENT = new Set([
  OrderStatus.POS_SUBMITTING,
  OrderStatus.POS_SUBMITTED,
  OrderStatus.POS_ACCEPTED,
]);
