<?php
/**
 * kldfood API на PHP (для хостинга без Node — reg.ru). Порт apps/api/src/app.js + routes/*.
 * Все ответы и коды ошибок — как в Node-версии, фронт не меняется.
 * Настройки — из .env: путь в KLDFOOD_ENV, иначе ~/kldfood-api/.env, иначе apps/api/.env.
 */

declare(strict_types=1);

ini_set('display_errors', '0'); // ошибки — только в лог (~/logs/<домен>.error.log), не в ответ
ini_set('log_errors', '1');

require __DIR__ . '/lib/core.php';
require __DIR__ . '/lib/auth.php';
require __DIR__ . '/lib/stores.php';
require __DIR__ . '/lib/menu.php';
require __DIR__ . '/lib/catalog.php';
require __DIR__ . '/lib/orders.php';
require __DIR__ . '/lib/price-sync.php';

// На сервере код лежит в ~/kldfood-php → настройки в ~/kldfood-api/.env; локально — apps/api/.env.
foreach ([getenv('KLDFOOD_ENV') ?: '', dirname(__DIR__) . '/kldfood-api/.env', dirname(__DIR__) . '/api/.env'] as $envFile) {
    if ($envFile !== '' && is_file($envFile)) { env_load($envFile); break; }
}

set_exception_handler(function (Throwable $e) {
    if ($e instanceof HttpError) send_json($e->status, ['error' => $e->errorCode] + $e->extra);
    error_log('[kldfood-api] ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    send_json(500, ['error' => 'internal_error']);
});
set_error_handler(function (int $no, string $msg, string $file, int $line) {
    if (!(error_reporting() & $no)) return false;
    throw new ErrorException($msg, 0, $no, $file, $line);
});

apply_cors();

$method = request_method();
$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$path = rawurldecode($path);
$prefix = rtrim(env('API_MOUNT_PREFIX', '/api'), '/');
if ($prefix !== '' && str_starts_with($path, $prefix)) $path = substr($path, strlen($prefix));
$path = '/' . trim($path, '/');

// Админ-API (2026-12-14): ответы не кешируются; изменения — только запросами со своего сайта.
if (str_starts_with($path, '/admin/')) {
    header('Cache-Control: no-store');
    if (!in_array($method, ['GET', 'HEAD', 'OPTIONS'], true)) require_same_origin();
}

/** Совпадение маршрута: '/menu/products/:id' → ['id' => …] или null. */
function match_route(string $pattern, string $path): ?array
{
    $re = '#^' . preg_replace('#:([a-zA-Z]+)#', '(?P<$1>[^/]+)', $pattern) . '$#';
    if (!preg_match($re, $path, $m)) return null;
    return array_filter($m, 'is_string', ARRAY_FILTER_USE_KEY);
}

$routes = [];
function route(string $method, string $pattern, callable $handler): void
{
    global $routes;
    $routes[] = [$method, $pattern, $handler];
}

// ===================== публичные =====================

route('GET', '/health', fn() => send_json(200, ['ok' => true, 'service' => 'kldfood-api']));

route('GET', '/locations', fn() => send_json(200, ['locations' => locations()]));
route('GET', '/locations/:id', function ($p) {
    $l = location_get($p['id']);
    $l ? send_json(200, ['location' => $l]) : send_json(404, ['error' => 'location_not_found']);
});

route('GET', '/menu', function () {
    $loc = isset($_GET['locationId']) && is_string($_GET['locationId']) ? $_GET['locationId'] : null;
    $c = catalog_for_location($loc);
    send_json(200, [
        'source' => $c['source'], 'syncedAt' => $c['syncedAt'], 'locationId' => $c['locationId'],
        'categories' => $c['categories'], 'products' => array_map('to_public_product', $c['products']),
    ]);
});
route('GET', '/menu/products/:id', function ($p) {
    $loc = isset($_GET['locationId']) && is_string($_GET['locationId']) ? $_GET['locationId'] : '';
    foreach (catalog_for_location($loc)['products'] as $prod) {
        if ($prod['id'] === $p['id']) send_json(200, ['product' => to_public_product($prod)]);
    }
    send_json(404, ['error' => 'product_not_found']);
});

route('GET', '/hero-slides', fn() => send_json(200, ['slides' => slides_list()]));
route('GET', '/hero-slides/:id', function ($p) {
    $s = slide_get($p['id']);
    empty($s['hasPage']) ? send_json(404, ['error' => 'slide_page_not_found']) : send_json(200, ['slide' => $s]);
});

route('GET', '/reviews', fn() => send_json(200, ['reviews' => reviews_published()]));
route('POST', '/reviews', function () {
    rate_limit('review', 3600, 5, 'too_many_requests');
    $b = request_body();
    $author = trim(js_str($b['author'] ?? ''));
    $text = trim(js_str($b['text'] ?? ''));
    if ($author === '' || $text === '') send_json(400, ['error' => 'author_and_text_required']);
    $r = review_create($author, $text);
    send_json(201, ['ok' => true, 'id' => $r['id']]);
});

route('GET', '/vacancies', fn() => send_json(200, ['vacancies' => vacancies_public()]));
route('GET', '/privacy-policy', fn() => send_json(200, ['policy' => privacy_get()]));

// ===================== заказы =====================

/** Актуальные цены корзины, заказ не создаётся (2026-12-14) — для «Цены обновились». */
route('POST', '/orders/quote', function () {
    rate_limit('quote', 60, 60, 'too_many_requests');
    $b = request_body();
    if (count(is_list_array($b['items'] ?? null) ? $b['items'] : []) > 50) send_json(400, ['error' => 'too_many_items']);
    $loc = location_get($b['locationId'] ?? null);
    if (!$loc) send_json(400, ['error' => 'invalid_location']);
    send_json(200, quote_cart($loc['id'], is_list_array($b['items'] ?? null) ? $b['items'] : []));
});

route('POST', '/orders', function () {
    rate_limit('order', 600, 20, 'too_many_requests');
    $b = request_body();
    $f = $b['fulfillment'] ?? null;
    if ($f !== 'delivery' && $f !== 'pickup') send_json(400, ['error' => 'invalid_fulfillment']);
    $loc = location_get($b['locationId'] ?? null);
    if (!$loc) send_json(400, ['error' => 'invalid_location']);
    if ($f === 'delivery' && !$loc['delivery']) send_json(400, ['error' => 'delivery_not_available']);
    if ($f === 'pickup' && !$loc['pickup']) send_json(400, ['error' => 'pickup_not_available']);

    $cart = is_list_array($b['items'] ?? null) ? $b['items'] : [];
    // Ограничения на размер запроса (2026-12-14): защита от мусорных/огромных заказов.
    if (count($cart) > 50) send_json(400, ['error' => 'too_many_items']);
    foreach (['comment' => 1000] as $k => $max) if (mb_strlen(js_str($b[$k] ?? '')) > $max) send_json(400, ['error' => 'invalid_' . $k]);
    if (is_array($b['customer'] ?? null)) foreach (['name' => 100, 'phone' => 32, 'email' => 120] as $k => $max) {
        if (mb_strlen(js_str($b['customer'][$k] ?? '')) > $max) send_json(400, ['error' => 'invalid_customer']);
    }
    // Цена — из iiko: если цены не сверялись дольше 2 минут, сначала берём свежие из iiko (2026-12-14).
    // iiko не ответил — работаем с последними синхронизированными ценами (они тоже из iiko).
    price_sync_if_stale(120);
    $priced = validate_and_price_cart($loc['id'], $cart);
    if (!$priced['ok']) send_json(422, ['error' => $priced['error'], 'details' => $priced['details'] ?? null]);
    // Сумма, которую покупатель видел. Не совпала (цены обновились из iiko) — заказ не создаём (2026-12-14).
    if (array_key_exists('expectedAmountRub', $b) && abs((float)js_number($b['expectedAmountRub']) - $priced['amountRub']) > 0.009) {
        send_json(409, ['error' => 'prices_changed'] + quote_cart($loc['id'], $cart));
    }

    $id = uuid4();
    // Сохраняем только известные поля покупателя (2026-12-14), а не всё, что прислали.
    $customer = array_map('js_str', array_intersect_key(is_array($b['customer'] ?? null) ? $b['customer'] : [], ['name' => 1, 'phone' => 1, 'email' => 1]));
    if (strlen((string)json_encode($b['deliveryAddress'] ?? null)) > 1000 || strlen((string)json_encode($b['scheduledAt'] ?? null)) > 64) {
        send_json(400, ['error' => 'invalid_request']);
    }
    order_save([
        'id' => $id,
        'status' => ST_AWAITING_PAYMENT,
        'fulfillment' => $f,
        'locationId' => $loc['id'],
        'iikoOrganizationId' => $loc['iikoOrganizationId'],
        'iikoTerminalGroupId' => $loc['iikoTerminalGroupId'],
        'cartInput' => $cart,
        'validatedLines' => $priced['lines'],
        'items' => $priced['lines'],
        'customer' => $customer ?: new stdClass(),
        'deliveryAddress' => $f === 'delivery' ? ($b['deliveryAddress'] ?? null) : null,
        'comment' => $b['comment'] ?? '',
        'scheduledAt' => $b['scheduledAt'] ?? null,
        'amountRub' => $priced['amountRub'],
        'createdAt' => now_iso(),
        'updatedAt' => now_iso(),
    ]);

    $pay = yookassa_create_payment($id, $priced['amountRub'], 'Заказ ' . substr($id, 0, 8), isset($customer['email']) ? js_str($customer['email']) : null);
    order_save(array_merge(order_get($id), ['paymentId' => $pay['paymentId'], 'paymentStub' => $pay['stub'] ?? false]));

    send_json(201, [
        'order' => public_order_view(order_get($id)),
        'payment' => ['confirmationUrl' => $pay['confirmationUrl'], 'stub' => $pay['stub']],
    ]);
});

route('GET', '/orders/:id', function ($p) {
    $o = order_get($p['id']);
    $o ? send_json(200, ['order' => public_order_view($o)]) : send_json(404, ['error' => 'order_not_found']);
});

/** Dev/stub: имитация webhook ЮKassa. В production — 404. */
route('POST', '/orders/:id/dev-confirm-payment', function ($p) {
    if (cfg()['nodeEnv'] === 'production') send_json(404, ['error' => 'not_found']);
    $o = order_get($p['id']);
    if (!$o) send_json(404, ['error' => 'order_not_found']);
    $result = handle_payment_succeeded([
        'id' => $o['paymentId'] ?? "stub_{$o['id']}",
        'status' => 'succeeded',
        'metadata' => ['orderId' => $o['id']],
        'amount' => ['value' => (string)$o['amountRub']],
    ]);
    send_json(200, ['result' => $result, 'order' => public_order_view(order_get($o['id']))]);
});

// ===================== вебхуки =====================

route('POST', '/webhooks/yookassa', function () {
    $b = request_body();
    if (($b['event'] ?? null) === 'payment.succeeded' && is_array($b['object'] ?? null)) {
        $r = handle_payment_succeeded($b['object']);
        error_log('[yookassa webhook] ' . json_encode($r, JSON_UNESCAPED_UNICODE));
    }
    send_status(200);
});

route('POST', '/webhooks/iiko', function () {
    $expected = cfg()['iiko']['webhookAuthToken'];
    $received = preg_replace('/^Bearer\s+/i', '', request_header('Authorization'));
    if ($expected === '' || !hash_equals($expected, (string)$received)) send_status(401);
    $raw = request_json_raw();
    $events = is_list_array($raw) ? $raw : [$raw];
    foreach ($events as $ev) {
        $ev = is_array($ev) ? $ev : [];
        $info = is_array($ev['eventInfo'] ?? null) ? $ev['eventInfo'] : [];
        $order = isset($info['id']) ? order_get((string)$info['id']) : null;
        if (($ev['eventType'] ?? null) === 'DeliveryOrderUpdate' && $order) {
            if (($info['creationStatus'] ?? null) === 'Success' && $order['status'] === ST_POS_SUBMITTED) {
                order_transition($order['id'], ST_POS_SUBMITTED, ST_POS_ACCEPTED, ['posAcceptedAt' => now_iso()]);
            }
            if (($info['creationStatus'] ?? null) === 'Error') {
                order_transition($order['id'], [ST_POS_SUBMITTED, ST_POS_ACCEPTED], ST_POS_FAILED, ['posLastError' => json_encode($info['errorInfo'] ?? new stdClass())]);
            }
            $kitchen = $info['order']['status'] ?? null;
            if ($kitchen) order_save(array_merge(order_get($order['id']), ['posKitchenStatus' => $kitchen, 'updatedAt' => now_iso()]));
        }
        if (($ev['eventType'] ?? null) === 'DeliveryOrderError' && $order) {
            order_transition($order['id'], [ST_POS_SUBMITTED, ST_POS_ACCEPTED], ST_POS_FAILED, ['posLastError' => json_encode($info['errorInfo'] ?? $info)]);
        }
    }
    send_status(200);
});

// ===================== админка: вход и пользователи =====================

route('POST', '/admin/auth/login', function () {
    rate_limit('login', 900, 10, 'too_many_attempts');
    $b = request_body();
    $u = js_str($b['username'] ?? '');
    $pw = js_str($b['password'] ?? '');
    if ($u === '' || $pw === '') send_json(400, ['error' => 'credentials_required']);
    if (mb_strlen($u) > 64 || strlen($pw) > 200) send_json(401, ['error' => 'invalid_credentials']);
    login_guard_check($u);
    $user = admin_verify_password($u, $pw);
    if (!$user) {
        login_guard_fail($u);
        send_json(401, ['error' => 'invalid_credentials']);
    }
    login_guard_reset($u);
    issue_session_cookie($user);
    send_json(200, ['user' => $user]);
});
route('POST', '/admin/auth/logout', function () { clear_session_cookie(); send_json(200, ['ok' => true]); });
route('GET', '/admin/auth/me', fn() => send_json(200, ['user' => require_auth()]));
route('PATCH', '/admin/auth/password', function () {
    $s = require_master();
    $b = request_body();
    try {
        admin_change_password($s['id'], $b['currentPassword'] ?? null, $b['newPassword'] ?? null);
    } catch (HttpError $e) {
        send_json(400, ['error' => $e->errorCode]);
    }
    send_json(200, ['ok' => true]);
});

route('GET', '/admin/users', function () { require_master(); send_json(200, ['users' => admin_list(), 'permissions' => ADMIN_PERMISSIONS]); });
route('POST', '/admin/users', function () { require_master(); send_json(201, ['user' => admin_create(request_body())]); });
route('PATCH', '/admin/users/:id/password', function ($p) {
    require_master();
    admin_set_password($p['id'], request_body()['newPassword'] ?? null);
    send_json(200, ['ok' => true]);
});
route('PATCH', '/admin/users/:id/permissions', function ($p) {
    require_master();
    send_json(200, ['user' => admin_set_permissions($p['id'], request_body()['permissions'] ?? null)]);
});
route('DELETE', '/admin/users/:id', function ($p) {
    require_master();
    $u = admin_delete($p['id']);
    $u ? send_json(200, ['ok' => true, 'user' => $u]) : send_json(404, ['error' => 'user_not_found']);
});

// ===================== админка: слайдер =====================

route('GET', '/admin/hero-slides', function () { require_permission('slider'); send_json(200, ['slides' => slides_list()]); });
route('POST', '/admin/hero-slides', function () { require_permission('slider'); send_json(201, ['slide' => slide_create(request_body())]); });
route('PUT', '/admin/hero-slides/reorder', function () {
    require_permission('slider');
    $s = slides_reorder(request_body()['order'] ?? null);
    $s === null ? send_json(400, ['error' => 'invalid_order']) : send_json(200, ['slides' => $s]);
});
route('PUT', '/admin/hero-slides/:id', function ($p) {
    require_permission('slider');
    $s = slide_update($p['id'], request_body());
    $s ? send_json(200, ['slide' => $s]) : send_json(404, ['error' => 'slide_not_found']);
});
route('DELETE', '/admin/hero-slides/:id', function ($p) {
    require_permission('slider');
    $s = slide_delete($p['id']);
    if (!$s) send_json(404, ['error' => 'slide_not_found']);
    slide_delete_images($p['id']);
    send_json(200, ['ok' => true, 'slide' => $s]);
});
route('POST', '/admin/hero-slides/:id/image', function ($p) {
    require_permission('slider');
    $tmp = uploaded_file('image', 12 * 1024 * 1024);
    $variant = $_POST['variant'] ?? null;
    if ($variant !== 'desktop' && $variant !== 'mobile') send_json(400, ['error' => 'invalid_variant']);
    if (!slide_get($p['id'])) send_json(404, ['error' => 'slide_not_found']);
    $r = slide_save_image($p['id'], $variant, $tmp);
    $r ? send_json(200, $r) : send_json(404, ['error' => 'slide_not_found']);
});

// ===================== админка: меню =====================

route('GET', '/admin/menu', function () { require_permission('menu'); send_json(200, menu_catalog()); });
route('GET', '/admin/menu/iiko-directory', function () { require_permission('menu'); send_json(200, iiko_directory_get()); });
route('PUT', '/admin/menu/iiko-directory', function () { require_permission('menu'); send_json(200, iiko_directory_update(request_body())); });
route('GET', '/admin/menu/iiko-directory/verify', function () { require_permission('menu'); send_json(200, iiko_menu_check()); });
// Синхронизация цен с iiko (2026-12-14): журнал, ручной запуск, запуск из cron хостинга.
route('GET', '/admin/menu/iiko-price-sync', function () { require_permission('menu'); send_json(200, price_sync_log()); });
route('POST', '/admin/menu/iiko-price-sync', function () {
    require_permission('menu');
    $result = price_sync_run('admin');
    send_json(200, ['result' => $result, 'log' => price_sync_log()]);
});
route('POST', '/cron/price-sync', function () {
    $token = env('PRICE_SYNC_TOKEN');
    $given = (string)($_SERVER['HTTP_X_CRON_TOKEN'] ?? '');
    if ($token === '' || strlen($token) < 24 || !hash_equals($token, $given)) send_json(404, ['error' => 'not_found']);
    $r = price_sync_run('cron');
    send_json(200, ['ok' => $r['ok'], 'changed' => count($r['changes'] ?? []), 'error' => $r['error'] ?? null]);
});

route('POST', '/admin/menu/categories', function () { require_permission('menu'); send_json(201, ['category' => category_create(request_body())]); });
route('PUT', '/admin/menu/categories/:id', function ($p) {
    require_permission('menu');
    $c = category_update($p['id'], request_body());
    $c ? send_json(200, ['category' => $c]) : send_json(404, ['error' => 'category_not_found']);
});
route('DELETE', '/admin/menu/categories/:id', function ($p) {
    require_permission('menu');
    $r = category_delete($p['id']);
    if (($r['error'] ?? null) === 'category_not_found') send_json(404, ['error' => $r['error']]);
    if (($r['error'] ?? null) === 'category_has_products') send_json(409, ['error' => $r['error']]);
    send_json(200, ['ok' => true, 'category' => $r['category']]);
});
route('POST', '/admin/menu/categories/:id/image', function ($p) {
    require_permission('menu');
    $tmp = uploaded_file('image', 12 * 1024 * 1024);
    if (!menu_category($p['id'])) send_json(404, ['error' => 'category_not_found']);
    $r = category_save_image($p['id'], $tmp);
    $r ? send_json(200, $r) : send_json(404, ['error' => 'category_not_found']);
});

route('POST', '/admin/menu/products', function () {
    require_permission('menu');
    $r = product_create(request_body());
    if (($r['error'] ?? null) === 'category_not_found') send_json(404, ['error' => $r['error']]);
    send_json(201, ['product' => $r['product']]);
});
route('PUT', '/admin/menu/categories/:categoryId/products/reorder', function ($p) {
    require_permission('menu');
    $r = products_reorder($p['categoryId'], request_body()['order'] ?? null);
    $r === null ? send_json(400, ['error' => 'invalid_order']) : send_json(200, ['products' => $r]);
});
route('PUT', '/admin/menu/products/:id', function ($p) {
    require_permission('menu');
    $r = product_update($p['id'], request_body());
    $r ? send_json(200, ['product' => $r]) : send_json(404, ['error' => 'product_not_found']);
});
route('DELETE', '/admin/menu/products/:id', function ($p) {
    require_permission('menu');
    $r = product_delete($p['id']);
    if (($r['error'] ?? null) === 'product_not_found') send_json(404, ['error' => $r['error']]);
    send_json(200, ['ok' => true, 'product' => $r['product']]);
});
route('POST', '/admin/menu/products/:id/image', function ($p) {
    require_permission('menu');
    $tmp = uploaded_file('image', 12 * 1024 * 1024);
    if (!menu_product($p['id'])) send_json(404, ['error' => 'product_not_found']);
    $r = product_save_image($p['id'], $tmp);
    $r ? send_json(200, $r) : send_json(404, ['error' => 'product_not_found']);
});

route('POST', '/admin/menu/products/:id/modifiers', function ($p) {
    require_permission('menu');
    $r = modifier_create($p['id'], request_body());
    $r ? send_json(201, $r) : send_json(404, ['error' => 'product_not_found']);
});
route('PUT', '/admin/menu/products/:id/modifiers/reorder', function ($p) {
    require_permission('menu');
    $r = modifiers_reorder($p['id'], request_body()['order'] ?? null);
    $r ? send_json(200, $r) : send_json(400, ['error' => 'invalid_order']);
});
route('PUT', '/admin/menu/products/:id/modifiers/:modifierId', function ($p) {
    require_permission('menu');
    $r = modifier_update($p['id'], $p['modifierId'], request_body());
    $r ? send_json(200, $r) : send_json(404, ['error' => 'modifier_not_found']);
});
route('DELETE', '/admin/menu/products/:id/modifiers/:modifierId', function ($p) {
    require_permission('menu');
    $r = modifier_delete($p['id'], $p['modifierId']);
    $r ? send_json(200, ['ok' => true, 'product' => $r['product']]) : send_json(404, ['error' => 'modifier_not_found']);
});
route('POST', '/admin/menu/products/:id/modifiers/:modifierId/image', function ($p) {
    require_permission('menu');
    $tmp = uploaded_file('image', 12 * 1024 * 1024);
    $r = modifier_save_image($p['id'], $p['modifierId'], $tmp);
    $r ? send_json(200, $r) : send_json(404, ['error' => 'modifier_not_found']);
});

route('POST', '/admin/menu/products/:id/removables', function ($p) {
    require_permission('menu');
    $r = removable_create($p['id'], request_body());
    $r ? send_json(201, $r) : send_json(404, ['error' => 'product_not_found']);
});
route('PUT', '/admin/menu/products/:id/removables/reorder', function ($p) {
    require_permission('menu');
    $r = removables_reorder($p['id'], request_body()['order'] ?? null);
    $r ? send_json(200, $r) : send_json(400, ['error' => 'invalid_order']);
});
route('PUT', '/admin/menu/products/:id/removables/:itemId', function ($p) {
    require_permission('menu');
    $r = removable_update($p['id'], $p['itemId'], request_body());
    $r ? send_json(200, $r) : send_json(404, ['error' => 'removable_not_found']);
});
route('DELETE', '/admin/menu/products/:id/removables/:itemId', function ($p) {
    require_permission('menu');
    $r = removable_delete($p['id'], $p['itemId']);
    $r ? send_json(200, ['ok' => true, 'product' => $r['product']]) : send_json(404, ['error' => 'removable_not_found']);
});
route('POST', '/admin/menu/products/:id/removables/:itemId/image', function ($p) {
    require_permission('menu');
    $tmp = uploaded_file('image', 12 * 1024 * 1024);
    $r = removable_save_image($p['id'], $p['itemId'], $tmp);
    $r ? send_json(200, $r) : send_json(404, ['error' => 'removable_not_found']);
});

// ===================== админка: отзывы, вакансии, политика =====================

route('GET', '/admin/reviews', function () { require_permission('reviews'); send_json(200, ['reviews' => reviews_all()]); });
route('PUT', '/admin/reviews/:id/publish', function ($p) {
    require_permission('reviews');
    $r = review_publish($p['id']);
    $r ? send_json(200, ['review' => $r]) : send_json(404, ['error' => 'review_not_found']);
});
route('DELETE', '/admin/reviews/:id', function ($p) {
    require_permission('reviews');
    $r = review_delete($p['id']);
    $r ? send_json(200, ['ok' => true, 'review' => $r]) : send_json(404, ['error' => 'review_not_found']);
});

route('GET', '/admin/vacancies', function () { require_permission('career'); send_json(200, ['vacancies' => vacancies_list()]); });
route('POST', '/admin/vacancies', function () { require_permission('career'); send_json(201, ['vacancy' => vacancy_create(request_body())]); });
route('PUT', '/admin/vacancies/reorder', function () {
    require_permission('career');
    $v = vacancies_reorder(request_body()['order'] ?? null);
    $v === null ? send_json(400, ['error' => 'invalid_order']) : send_json(200, ['vacancies' => $v]);
});
route('PUT', '/admin/vacancies/:id', function ($p) {
    require_permission('career');
    $v = vacancy_update($p['id'], request_body());
    $v ? send_json(200, ['vacancy' => $v]) : send_json(404, ['error' => 'vacancy_not_found']);
});
route('DELETE', '/admin/vacancies/:id', function ($p) {
    require_permission('career');
    if (!vacancy_get($p['id'])) send_json(404, ['error' => 'vacancy_not_found']);
    send_json(200, ['ok' => true, 'vacancy' => vacancy_delete($p['id'])]);
});

route('GET', '/admin/privacy-policy', function () { require_permission('privacy'); send_json(200, ['policy' => privacy_get()]); });
route('PUT', '/admin/privacy-policy', function () {
    require_permission('privacy');
    $r = privacy_update_text(request_body());
    $r['ok'] ? send_json(200, ['policy' => $r['policy']]) : send_json(400, ['error' => $r['error']]);
});
route('POST', '/admin/privacy-policy/pdf', function () {
    require_permission('privacy');
    $tmp = uploaded_file('pdf', 15 * 1024 * 1024);
    $name = (string)($_FILES['file']['name'] ?? '');
    $r = privacy_save_pdf($tmp, $name);
    $r['ok'] ? send_json(200, ['policy' => $r['policy']]) : send_json(400, ['error' => $r['error']]);
});

// ===================== диспетчер =====================

$allowedForPath = false;
foreach ($routes as [$m, $pattern, $handler]) {
    $params = match_route($pattern, $path);
    if ($params === null) continue;
    $allowedForPath = true;
    if ($m === $method || ($method === 'HEAD' && $m === 'GET')) {
        $handler($params);
        exit;
    }
}
// Express без маршрута отвечает 404 (HTML); отдаём JSON — фронту так проще.
send_json(404, ['error' => 'not_found']);
