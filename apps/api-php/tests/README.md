# Сценарный тест API (Node ↔ PHP)

`api-scenario.mjs` проходит 75 шагов: вход, меню (категории, товары, размеры, добавки, фото), справочник iiko,
заказ + оплата-заглушка, вебхуки, слайды, отзывы, вакансии, политика + PDF, пользователи и права.
Пишет лог `{step,status,body}` — два лога (Node и PHP) сравниваются после замены случайных id/времени.

**Только на копии данных** (тест создаёт и удаляет записи, пишет заказы):
1. Скопировать `apps/api/data/*.json` во временную папку, добавить тестового master-админа (bcryptjs, cost 10).
2. Node: `API_DATA_DIR=… WEB_PUBLIC_DIR=… NODE_ENV=development ADMIN_JWT_SECRET=… PORT=3012 node apps/api/src/index.js`
   → `node api-scenario.mjs http://localhost:3012/api <user> <pass> apps/web/public/images/logodevil.png out-node.json`
3. PHP на сервере: та же копия в `~/_apitest/`, `.env` с `API_MOUNT_PREFIX=/zz-apitest`, вход
   `~/www/<домен>/zz-apitest/index.php` (`putenv("KLDFOOD_ENV=…"); require ~/kldfood-php/index.php`) + `.htaccess` как у `api/`.
   До переключения DNS: `node --import file:///…/resolve-hook.mjs api-scenario.mjs https://<домен>/zz-apitest …`
4. После — `~/_apitest` и `zz-apitest/` перенести в `~/_backup/tests/`.

2026-11-26: 75/75 совпали (кроме адреса сайта в ссылке-заглушке оплаты).
