# API на PHP (для хостинга reg.ru) — анализ и устройство

Дата: 2026-11-26. Причина: на reg.ru Хост-0 нельзя запускать Node как сервис (Passenger запрещён), PHP 8.3 — есть.
Node-версия (`apps/api`) остаётся как эталон и для локальной разработки; прод — `apps/api-php`.
Точка возврата до переделки: git-тег `before-cgi-2026-11-26`.

## Что переносим (Node → PHP)

| Node (`apps/api/src`) | PHP (`apps/api-php`) |
|---|---|
| `app.js`, `routes/*.js` (Express) | `index.php` — свой маленький роутер |
| `config.js`, `paths.js`, dotenv | `lib/core.php` — читает `~/kldfood-api/.env` (тот же файл, что был у Node) |
| `middleware/admin-auth.js` (jsonwebtoken, cookie) | `lib/auth.php` — JWT HS256 руками, тот же секрет и cookie `admin_session` |
| `middleware/rate-limit.js` (в памяти) | `lib/core.php` — лимиты в файлах `data/_ratelimit/` |
| `services/*-store.js` (JSON-файлы) | `lib/stores.php` — те же JSON, запись атомарно + `flock` |
| `menu-store.js`, `product-size-sync.js`, `iiko-directory.js` | `lib/menu.php` |
| `catalog*.js`, `cart-validation.js`, `cart-modifiers.js` | `lib/catalog.php` |
| `order-store.js` (**в памяти — терялось при рестарте**) | `lib/orders.php` — файл на заказ `data/orders/<id>.json` |
| `payment-handler.js`, `yookassa.js`, `iiko-*.js` (fetch) | `lib/orders.php`, `lib/integrations.php` (curl) |
| `sharp` (webp) | GD `imagewebp` + поворот по EXIF |
| `multer` | `$_FILES` |
| `bcryptjs` | `password_verify` / `password_hash` — старые хеши подходят |

Формат JSON-ответов и коды ошибок — **те же**, фронт не меняется.

## Эндпоинты (все под `/api`)
Публичные: `GET health, locations, locations/:id, menu, menu/products/:id, hero-slides, hero-slides/:id, reviews, vacancies, privacy-policy`, `POST reviews`, `POST orders`, `GET orders/:id`, `POST orders/:id/dev-confirm-payment` (не в production), `POST webhooks/yookassa`, `POST webhooks/iiko`.
Админка: `admin/auth` (login, logout, me, password), `admin/users` (master), `admin/hero-slides`, `admin/menu` (категории, товары, добавки, убираемые ингредиенты, картинки, reorder, iiko-directory), `admin/reviews`, `admin/vacancies`, `admin/privacy-policy` (+ PDF).

## Размещение на сервере
- Код: `~/kldfood-php/` (вне веб-папки). В сайте — только `~/www/<домен>/api/index.php` (одна строка `require`) и `api/.htaccess` (всё → index.php, проброс Authorization).
- Данные: `~/kldfood-api/data/` (как было). Заказы — `data/orders/`, лимиты — `data/_ratelimit/`.
- Картинки и PDF — в `~/www/<домен>/images/…`, `docs/` (как было).
- Настройки: `~/kldfood-api/.env` (`ADMIN_JWT_SECRET`, `WEB_ORIGIN`, `WEB_PUBLIC_DIR`, `API_DATA_DIR`, ключи ЮKassa/iiko — дописываются вручную).

## Риски / что проверить
- `{}` vs `[]` в JSON (PHP-массивы) — объекты отдаём как `stdClass`.
- Сортировка `localeCompare` → `strcmp` (id латиницей — совпадает).
- Конкурентная запись — `flock` на файл хранилища.
- Локально PHP пока нет — проверка на сервере (`curl --resolve`), позже можно поставить PHP на Windows.
