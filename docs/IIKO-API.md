# iikoCloud API — выжимка для kldfood

Источник: https://api.iiko.help/docs/api-reference/ (OpenAPI 3.0.1, 338 методов).
Локальная копия спецификации: `Desktop/plugin-redoc-0.yaml` (скачана 2026-10-20).
Базовый URL облака: `https://api-ru.iiko.services`. Все методы — `POST` с JSON, кроме пары устаревших `GET`.

Нам нужна малая часть: авторизация, меню, стоп-листы, создание заказа-доставки, статусы, вебхуки.
Склад, финансы, номенклатура (редактирование), лояльность, банкеты — не трогаем.

---

## 1. Доступ (с этого начинаем)

Новая схема — `/api/v2/access_token`, нужны **три** значения:

| Значение | Кто и где получает |
|----------|--------------------|
| `appId` | **Мы.** Регистрация на портале разработчика https://public-api.iikoweb.ru/portal → данные компании → «создать приложение» |
| `clientSecret` | **Мы.** Выдаётся там же **один раз** при создании приложения — сразу сохранить в `.env` |
| `apiKey` | **Заказчик.** iikoWeb → «Интеграции» → «API-ключи». Ключ определяет, к каким точкам (организациям) есть доступ |

```http
POST /api/v2/access_token
{ "appId": "...", "clientSecret": "...", "apiKey": "..." }
→ { "correlationId": "...", "token": "<JWT>" }
```

- Токен живёт **1 час** (`exp` в JWT), refresh-токена нет — запрашивать новый заранее и кешировать.
- Дальше во всех запросах: `Authorization: Bearer <token>`, опционально заголовок `Timeout: <сек>` (по умолчанию 15).
- Старый `/api/1/access_token` с одним `apiLogin` помечен **Deprecated**.

`.env` на сервере:

```env
IIKO_API_URL=https://api-ru.iiko.services
IIKO_APP_ID=
IIKO_CLIENT_SECRET=
IIKO_API_KEY=
IIKO_WEBHOOK_AUTH_TOKEN=   # придумываем сами, iiko пришлёт его в вебхуке
```

## 2. Справочники (один раз при настройке / по расписанию)

| Метод | Зачем |
|-------|-------|
| `/api/1/organizations` | id организаций (точек) → `organizationId` |
| `/api/1/terminal_groups` | группа терминалов точки → `terminalGroupId`, куда падает заказ |
| `/api/1/terminal_groups/is_alive` | касса онлайн? (не принимать заказ, если точка оффлайн) |
| `/api/1/payment_types` | id типа оплаты для онлайн-оплаты (ЮKassa) → `paymentTypeId` |
| `/api/1/deliveries/order_types` | типы заказа (альтернатива `orderServiceType`) |

## 3. Меню и стоп-лист

| Метод | Комментарий |
|-------|-------------|
| `/api/2/menu` | список внешних меню + ценовые категории → `externalMenuId`, `priceCategoryId` |
| `/api/menu/v3/by_id` | **актуальный** способ получить меню (`externalMenuId`, `organizationId`, `priceCategoryId?`) |
| `/api/1/nomenclature`, `/api/2/menu/by_id` | Deprecated — не использовать |
| `/api/1/stop_lists` | стоп-лист по организациям/терминалам (`returnSize: true` — с размерами) |
| `/api/1/stop_lists/check` | проверить позиции заказа на стоп перед созданием |

Структура меню V3 → наш каталог:

- `itemsGroups[]` → категории (`cat-shawarma`, `cat-doner`…)
- `itemsGroups[].items[]` → товар: `productId`, `name`, `description`, `sortOrder`, `isHidden`
- `item.sizePrices[]` → **размеры** (Мини/Стандарт/Мега): `sizeId`, `sizeName`, `price`, `weight`, `isDefault`, `isHidden` — у iiko размеры родные, наш `product-size-sync.js` под это ложится
- `item.modifierGroups[]` → группы допов (соусы, добавки, «убрать»): `id`, `restrictions` (min/max), `items[]` с `id`, `name`, ценой
- Цены приходят в меню — **источником истины по цене должна быть iiko**

## 4. Создание заказа

```http
POST /api/1/deliveries/create
{
  "organizationId": "<uuid>",
  "terminalGroupId": "<uuid>",
  "createOrderSettings": { "checkStopList": true, "transportToFrontTimeout": 60 },
  "order": {
    "id": "<наш UUID заказа — идемпотентность>",
    "externalNumber": "<короткий номер для клиента>",
    "orderServiceType": "DeliveryByClient",      // самовывоз; доставка — DeliveryByCourier (+ deliveryPoint)
    "completeBefore": "2026-10-20 18:30:00.000", // локальное время точки, null = «как можно скорее»
    "phone": "+79991234567",                     // обязателен, с «+», ≥ 8 цифр
    "customer": { "type": "one-time", "name": "Иван" },
    "comment": "...",
    "items": [{
      "type": "Product",
      "productId": "<uuid>",
      "productSizeId": "<uuid>",                 // обязателен, если у блюда шкала размеров
      "amount": 1,
      "price": 350,
      "modifiers": [{ "productId": "<uuid>", "productGroupId": "<uuid>", "amount": 1, "price": 30 }]
    }],
    "payments": [{
      "paymentTypeKind": "External",
      "paymentTypeId": "<uuid из payment_types>",
      "sum": 380,
      "isProcessedExternally": true              // оплачено снаружи (ЮKassa)
    }]
  }
}
```

- Обязательные: `organizationId`, `order.phone`, `order.items`. Либо `orderServiceType`, либо `orderTypeId` — не оба.
- `items[].type`: `Product` | `Compound` (пицца-половинки, нам не нужно).
- `payments[].paymentTypeKind`: `Cash` | `Card` | `LoyaltyCard` | `External`.
- `isFiscalizedExternally: true` — если чек пробивает ЮKassa (54-ФЗ), а не касса. **Уточнить у заказчика**, кто фискализирует.
- Метод — **команда**: ответ сразу, результат — через `/api/1/commands/status` (`InProgress` | `Success` | `Error`) или вебхук.
- `order.id` = наш UUID → повторная отправка не создаст дубль (то же, что `Order_Num` в R-Keeper).

## 5. Статусы и вебхуки

Настройка: `/api/1/webhooks/update_settings` (`organizationId`, `webHooksUri`, `authToken`, `webHooksFilter`).
Наш URL: `https://<домен>/api/webhooks/iiko`, проверяем `authToken`.

Полезные события `WebHookEventType`:

- `DeliveryOrderUpdate` — изменение заказа (`eventInfo` = OrderInfo со статусом)
- `DeliveryOrderError` — заказ не дошёл до кассы
- `StopListUpdate` — изменился стоп-лист → сбросить кеш меню
- `NomenclatureUpdate` — меню поменяли → перечитать меню

Статусы доставки (`DeliveryStatus`):
`Unconfirmed → WaitCooking → ReadyForCooking → CookingStarted → CookingCompleted → Waiting → OnWay → Delivered → Closed`, плюс `Cancelled`.

## 6. Как ложится на наш код

| Сейчас (R-Keeper) | Станет (iiko) |
|-------------------|---------------|
| `services/rkeeper-order.js` | `services/iiko-order.js` (`deliveries/create` + `commands/status`) |
| `rkeeperCode` в `menu-seed.json` | `iikoProductId`, `iikoSizeId`, `iikoModifierId`/`iikoGroupId` |
| `rkeeper_object_id` точки | `organizationId` + `terminalGroupId` |
| `POST /api/webhooks/rkeeper` | `POST /api/webhooks/iiko` |
| статусы `rkeeper_*` | `pos_submitting` / `pos_submitted` / `pos_accepted` / `pos_failed` |

Цепочка ЮKassa → webhook → проверка → отправка на кассу остаётся той же (см. [ORDER-FLOW.md](./ORDER-FLOW.md)).

**Сделано (2026-10-21):** R-Keeper убран; `iiko-client.js` (токен), `iiko-order.js` (deliveries/create, пока только самовывоз),
`POST /api/webhooks/iiko`, статусы `pos_*`, проверка доступа `npm run iiko:check -w @kldfood/api`.
Пока не заполнены id точки/товаров/оплаты — заказ не уходит в iiko, в `posResult.missing` видно, чего не хватает.

Где задаются id:

- точки — `apps/api/src/data/mock-locations.js` (`iikoOrganizationId`, `iikoTerminalGroupId`);
- блюда, размеры, группа допов, допы — админка → Меню → карточка товара → блок «Касса iiko»
  (id размеров сохраняются без перевода товара в ручной режим цен);
- тип оплаты — `IIKO_ONLINE_PAYMENT_TYPE_ID` в `apps/api/.env`.

## 7. Открытые вопросы к заказчику

1. Создан ли API-ключ в iikoWeb и к каким точкам он привязан.
2. Какое внешнее меню (`externalMenuId`) и ценовая категория — для сайта.
3. Какой тип оплаты в iiko завести под онлайн-оплату ЮKassa.
4. Кто фискализирует чек: ЮKassa (`isFiscalizedExternally`) или касса iiko.
5. Только самовывоз или ещё доставка (тогда нужны зоны, адреса: `/api/1/cities`, `/api/1/streets/by_city`, `/api/1/delivery_restrictions`).
