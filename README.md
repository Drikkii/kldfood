# FIRE FOOD — a food ordering site with iiko integration

A commercial project: the website of the FIRE FOOD street-food chain (Kaliningrad) — menu, cart, checkout,
an admin panel, and integration with the **iiko** POS system.

**Live site:** https://firefood39.ru  ·  **Demo (static build):** https://drikkii.github.io/kldfood/

## Features

**For customers**
- Menu with categories and subcategories, sizes (standard / mega), add-ons with limits, "remove an ingredient".
- In-browser cart and smart "Add to your order" recommendations (based on what is already in the cart).
- Pickup checkout with a ready-by time.
- If a price changed while an item was sitting in the cart, the site shows "Prices updated: 390 → 590 ₽"
  and will not let the customer pay an amount they did not see.

**For the owner (admin panel `/admin`)**
- Menu: categories, subcategories, products, sizes, add-ons, photos (automatic WebP conversion), ordering, hiding without deleting.
- Homepage slider, reviews, job openings, privacy policy (editor + PDF).
- Users with roles and per-section permissions.
- **iiko directory:** mapping dishes, sizes, add-ons and groups to POS ids, reconciliation with the iiko menu
  "in one click" and automatic filling-in of the ids it finds.
- **Prices from iiko:** scheduled sync (cron), before each order, and on demand; a change log
  and a menu backup before every edit.

## iiko integration (iikoCloud API v2)
- Reading the external menu, matching site items to POS items (sizes, modifiers, required groups).
- Building an order in iiko format: dish + size + modifiers + required "default" ones
  (for example, "no sugar" for drinks); verified on all 57 "dish × size" combinations.
- The price on the site is a copy of the price in the POS: discrepancies are impossible, iiko is the source of truth.

## Security
- Prices and totals are calculated **only on the server**; the client sends just the product id, size, add-ons and quantity.
- The total the customer saw is checked against the server's total (`409 prices_changed`), and the price is locked in at order time.
- Payment is confirmed only after verifying it with YooKassa via the API (a forged webhook will not pass).
- Admin login: bcrypt, JWT in an `HttpOnly` cookie, rate limiting by IP **and** by account,
  identical response time for existing and non-existing logins, CSRF protection.
- Secrets and data live outside the web root; service endpoints (cron) are token-protected.

## Stack and architecture

| Part | Technologies |
|---|---|
| Frontend | React 18, TypeScript, Vite, React Router; custom fonts (subset), lazy chunks, Lighthouse ~90 |
| API (reference, local development) | Node.js, Express |
| API (production) | PHP 8.3 — a port of the Node version for shared hosting without Node.js |
| Data | JSON files with locking (orders, menu, price log) |
| Integrations | iikoCloud API, YooKassa |
| Deployment | custom scripts (server backup → deploy → verification) — in a private repository; GitHub Actions for the demo |

An interesting solution: the client's hosting cannot run Node.js, so the production API was rewritten in PHP
one-to-one — responses match the Node version byte for byte, which is verified by a scenario test
(75 steps: admin panel, menu, photo upload, order, payment, permissions) — `apps/api-php/tests`.

```
apps/web      — site and admin panel (React + Vite)
apps/api      — Node.js API (reference)
apps/api-php  — production API in PHP 8.3
scripts       — build (inline CSS)
docs          — notes on iiko, the order flow, the PHP API
```

## Running locally
```bash
npm install
cp apps/api/.env.example apps/api/.env   # iiko/YooKassa keys are optional — stubs work without them
npm run dev:api    # http://localhost:3001
npm run dev:web    # http://localhost:5173
```

---
Author — Pavel ([@Drikkii](https://github.com/Drikkii)), frontend/full-stack developer.

Author: [Pavel (Drikkii)](https://github.com/Drikkii), full-stack JS/TS developer.

---

## Русская версия (Russian version)

# FIRE FOOD — сайт заказа еды с интеграцией iiko

Коммерческий проект: сайт сети стритфуда FIRE FOOD (Калининград) — меню, корзина, оформление заказа,
админ-панель и связка с кассовой системой **iiko**.

**Живой сайт:** https://firefood39.ru  ·  **Демо (статическая сборка):** https://drikkii.github.io/kldfood/

## Что умеет

**Для покупателя**
- Меню по категориям и подкатегориям, размеры (стандарт / мега), добавки с лимитами, «убрать ингредиент».
- Корзина в браузере, умные рекомендации «Добавьте к заказу» (зависят от того, что уже в корзине).
- Оформление заказа на самовывоз со временем готовности.
- Если цена изменилась, пока товар лежал в корзине, — сайт показывает «Цены обновились: 390 → 590 ₽»
  и не даст оплатить сумму, которую покупатель не видел.

**Для владельца (админ-панель `/admin`)**
- Меню: категории, подкатегории, товары, размеры, добавки, фото (автоконвертация в WebP), порядок, скрытие без удаления.
- Слайдер на главной, отзывы, вакансии, политика конфиденциальности (редактор + PDF).
- Пользователи с ролями и правами по разделам.
- **Справочник iiko:** привязка блюд, размеров, добавок и групп к id кассы, сверка с меню iiko
  «в один клик» и автоподстановка найденных id.
- **Цены из iiko:** синхронизация по расписанию (cron), перед каждым заказом и по кнопке; журнал изменений
  и бэкап меню перед каждой правкой.

## Интеграция с iiko (iikoCloud API v2)
- Чтение внешнего меню, сопоставление позиций сайта и кассы (размеры, модификаторы, обязательные группы).
- Сборка заказа в формате iiko: блюдо + размер + модификаторы + обязательные «по умолчанию»
  (например, «без сахара» к напиткам); проверено на всех 57 комбинациях «блюдо × размер».
- Цена на сайте — копия цены в кассе: расхождения невозможны, источник правды — iiko.

## Безопасность
- Цену и сумму считает **только сервер**; от клиента принимаются лишь id товара, размера, добавок и количество.
- Сумма, которую видел покупатель, сверяется с серверной (`409 prices_changed`), цена фиксируется в момент заказа.
- Оплата подтверждается только после проверки платежа у ЮKassa через API (поддельный вебхук не пройдёт).
- Вход в админку: bcrypt, JWT в `HttpOnly`-cookie, лимит попыток по IP **и** по учётной записи,
  одинаковое время ответа для существующих и несуществующих логинов, защита от CSRF.
- Секреты и данные — вне веб-папки; служебные адреса (cron) — по токену.

## Стек и архитектура

| Часть | Технологии |
|---|---|
| Фронтенд | React 18, TypeScript, Vite, React Router; свои шрифты (subset), ленивые чанки, Lighthouse ~90 |
| API (эталон, локальная разработка) | Node.js, Express |
| API (продакшен) | PHP 8.3 — порт Node-версии для виртуального хостинга без Node.js |
| Данные | JSON-файлы с блокировками (заказы, меню, журнал цен) |
| Интеграции | iikoCloud API, ЮKassa |
| Деплой | свои скрипты (бэкап сервера → выкладка → проверка) — в приватном репозитории; GitHub Actions для демо |

Интересное решение: хостинг заказчика не умеет запускать Node.js, поэтому продакшен-API переписан на PHP
один в один — ответы совпадают с Node-версией байт в байт, это проверяется сценарным тестом
(75 шагов: админка, меню, загрузка фото, заказ, оплата, права) — `apps/api-php/tests`.

```
apps/web      — сайт и админка (React + Vite)
apps/api      — API на Node.js (эталон)
apps/api-php  — продакшен-API на PHP 8.3
scripts       — сборка (inline CSS)
docs          — заметки по iiko, потоку заказа, PHP-API
```

## Запуск локально
```bash
npm install
cp apps/api/.env.example apps/api/.env   # ключи iiko/ЮKassa — по желанию, без них работают заглушки
npm run dev:api    # http://localhost:3001
npm run dev:web    # http://localhost:5173
```

---
Автор — Павел ([@Drikkii](https://github.com/Drikkii)), фронтенд/фулстек-разработчик.
