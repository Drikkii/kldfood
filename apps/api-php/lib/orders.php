<?php
/**
 * Заказы (файл на заказ, а не память процесса), ЮKassa, iiko.
 * Порт apps/api/src/{domain/order-status,services/order-store,payment-handler,yookassa,iiko-client,iiko-order}.js.
 */

declare(strict_types=1);

const ST_AWAITING_PAYMENT = 'awaiting_payment';
const ST_PAID = 'paid';
const ST_PAID_CART_INVALID = 'paid_cart_invalid';
const ST_POS_SUBMITTING = 'pos_submitting';
const ST_POS_SUBMITTED = 'pos_submitted';
const ST_POS_ACCEPTED = 'pos_accepted';
const ST_POS_FAILED = 'pos_failed';
const POS_TERMINAL_OR_SENT = [ST_POS_SUBMITTING, ST_POS_SUBMITTED, ST_POS_ACCEPTED];

// ================= хранилище заказов =================

function safe_key(string $s): string { return preg_match('/^[A-Za-z0-9_-]{1,100}$/', $s) ? $s : sha1($s); }
function order_path(string $id): string { return data_path('orders/' . safe_key($id) . '.json'); }
function payment_index_path(string $paymentId): string { return data_path('orders/_payments/' . sha1($paymentId)); }
function processed_path(string $paymentId): string { return data_path('orders/_processed/' . sha1($paymentId)); }

function write_marker(string $path, string $content): void
{
    if (!is_dir(dirname($path))) mkdir(dirname($path), 0755, true);
    file_put_contents($path, $content);
}

function order_get(string $id): ?array
{
    $p = order_path($id);
    return is_file($p) ? store_read($p) : null;
}

function order_save(array $order): array
{
    store_mutate(order_path($order['id']), function (&$cur) use ($order) { $cur = $order; }, []);
    if (!empty($order['paymentId'])) write_marker(payment_index_path((string)$order['paymentId']), $order['id']);
    return $order;
}

function order_by_payment(string $paymentId): ?array
{
    $p = payment_index_path($paymentId);
    return is_file($p) ? order_get(trim((string)file_get_contents($p))) : null;
}

function webhook_processed(string $paymentId): bool { return is_file(processed_path($paymentId)); }
function mark_webhook_processed(string $paymentId): void { write_marker(processed_path($paymentId), now_iso()); }

/** Атомарный переход статуса (CAS под flock) — защита от двойного webhook. */
function order_transition(string $id, string|array $from, string $to, array $patch = []): array
{
    if (!is_file(order_path($id))) return ['ok' => false, 'reason' => 'not_found', 'order' => null];
    $res = store_mutate(order_path($id), function (&$order, &$write) use ($from, $to, $patch) {
        $allowed = is_array($from) ? $from : [$from];
        if (!in_array($order['status'], $allowed, true)) { $write = false; return ['ok' => false, 'reason' => 'status_mismatch', 'order' => $order]; }
        $order = array_merge($order, $patch, ['status' => $to, 'updatedAt' => now_iso()]);
        return ['ok' => true, 'order' => $order];
    });
    if ($res['ok'] && !empty($res['order']['paymentId'])) write_marker(payment_index_path((string)$res['order']['paymentId']), $id);
    return $res;
}

function can_submit_to_pos(?array $o): bool
{
    if (!$o) return false;
    if (in_array($o['status'], POS_TERMINAL_OR_SENT, true)) return false;
    if (!empty($o['posSubmitStartedAt']) && $o['status'] !== ST_POS_FAILED) return false;
    return $o['status'] === ST_PAID || $o['status'] === ST_POS_FAILED;
}

function public_order_view(?array $o): ?array
{
    if (!$o) return null;
    return [
        'id' => $o['id'], 'status' => $o['status'], 'fulfillment' => $o['fulfillment'], 'locationId' => $o['locationId'],
        'amountRub' => $o['amountRub'], 'createdAt' => $o['createdAt'],
        'paidAt' => $o['paidAt'] ?? null, 'posAcceptedAt' => $o['posAcceptedAt'] ?? null,
    ];
}

// ================= HTTP-клиент =================

/** @return array{status:int, body:string} */
function http_call(string $method, string $url, array $headers = [], ?string $body = null, int $timeout = 30): array
{
    $ch = curl_init($url);
    $h = [];
    foreach ($headers as $k => $v) $h[] = "$k: $v";
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => $h,
        CURLOPT_TIMEOUT => $timeout,
        CURLOPT_CONNECTTIMEOUT => 10,
    ]);
    if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
    $resp = curl_exec($ch);
    if ($resp === false) {
        $err = curl_error($ch);
        curl_close($ch);
        throw new RuntimeException("http error: $err");
    }
    $status = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);
    return ['status' => $status, 'body' => (string)$resp];
}

// ================= ЮKassa =================

function yookassa_create_payment(string $orderId, int|float $amountRub, string $description, ?string $email): array
{
    $y = cfg()['yookassa'];
    if ($y['shopId'] === '' || $y['secretKey'] === '') {
        $base = $y['returnUrl'] !== '' ? $y['returnUrl'] : cfg()['webOrigin'];
        return ['stub' => true, 'paymentId' => "stub_$orderId", 'confirmationUrl' => "$base?orderId=$orderId&stub=1"];
    }
    $body = [
        'amount' => ['value' => number_format((float)$amountRub, 2, '.', ''), 'currency' => 'RUB'],
        'capture' => true,
        'confirmation' => ['type' => 'redirect', 'return_url' => $y['returnUrl']],
        'description' => $description,
        'metadata' => ['orderId' => $orderId],
    ];
    $r = http_call('POST', 'https://api.yookassa.ru/v3/payments', [
        'Authorization' => 'Basic ' . base64_encode($y['shopId'] . ':' . $y['secretKey']),
        'Content-Type' => 'application/json',
        'Idempotence-Key' => $orderId,
    ], json_encode($body, JSON_UNESCAPED_UNICODE));
    if ($r['status'] < 200 || $r['status'] >= 300) throw new RuntimeException("YooKassa error: {$r['status']} {$r['body']}");
    $data = json_decode($r['body'], true);
    return ['stub' => false, 'paymentId' => $data['id'], 'confirmationUrl' => $data['confirmation']['confirmation_url'] ?? null];
}

/** Повторная проверка платежа у ЮKassa (защита от подделки webhook). */
function yookassa_fetch_payment(string $paymentId): ?array
{
    $y = cfg()['yookassa'];
    if ($y['shopId'] === '' || $y['secretKey'] === '') return null;
    $r = http_call('GET', 'https://api.yookassa.ru/v3/payments/' . rawurlencode($paymentId), [
        'Authorization' => 'Basic ' . base64_encode($y['shopId'] . ':' . $y['secretKey']),
    ]);
    if ($r['status'] < 200 || $r['status'] >= 300) return null;
    return json_decode($r['body'], true);
}

// ================= iiko =================

/** Новая схема v2: appId + clientSecret + apiKey. */
function iiko_has_v2(): bool
{
    $i = cfg()['iiko'];
    return $i['appId'] !== '' && $i['clientSecret'] !== '' && $i['apiKey'] !== '';
}

/** v2 или классический api-логин (IIKO_API_LOGIN). */
function iiko_configured(): bool
{
    return iiko_has_v2() || cfg()['iiko']['apiLogin'] !== '';
}

/** Токен iiko живёт ~1 ч — кешируем в файле (процессы PHP не живут между запросами). */
function iiko_token(bool $force = false): string
{
    $cache = data_path('_cache/iiko-token.json');
    if (!$force && is_file($cache)) {
        $c = json_decode((string)file_get_contents($cache), true);
        if (($c['until'] ?? 0) > now_ms()) return $c['token'];
    }
    $i = cfg()['iiko'];
    $v2 = iiko_has_v2();
    $r = http_call('POST', $i['apiUrl'] . ($v2 ? '/api/v2/access_token' : '/api/1/access_token'), ['Content-Type' => 'application/json'],
        json_encode($v2 ? ['appId' => $i['appId'], 'clientSecret' => $i['clientSecret'], 'apiKey' => $i['apiKey']] : ['apiLogin' => $i['apiLogin']]));
    if ($r['status'] < 200 || $r['status'] >= 300) throw new RuntimeException("iiko auth failed: {$r['status']} {$r['body']}");
    $token = json_decode($r['body'], true)['token'];
    $payload = json_decode((string)b64url_decode(explode('.', $token)[1] ?? ''), true);
    $exp = is_array($payload) && is_numeric($payload['exp'] ?? null) ? (int)$payload['exp'] * 1000 : now_ms() + 50 * 60000;
    write_marker($cache, json_encode(['token' => $token, 'until' => $exp - 60000]));
    @chmod($cache, 0600);
    return $token;
}

function iiko_request(string $path, array $body = [], int $timeoutSec = 15): array
{
    if (!iiko_configured()) throw new RuntimeException('iiko not configured: set IIKO_API_LOGIN (or IIKO_APP_ID, IIKO_CLIENT_SECRET, IIKO_API_KEY)');
    for ($attempt = 0; $attempt < 2; $attempt++) {
        $token = iiko_token($attempt > 0);
        $r = http_call('POST', cfg()['iiko']['apiUrl'] . $path, [
            'Content-Type' => 'application/json',
            'Authorization' => "Bearer $token",
            'Timeout' => (string)$timeoutSec,
        ], json_encode($body, JSON_UNESCAPED_UNICODE), $timeoutSec + 10);
        if ($r['status'] === 401 && $attempt === 0) continue;
        if ($r['status'] < 200 || $r['status'] >= 300) throw new RuntimeException("iiko $path failed: {$r['status']} {$r['body']}");
        return $r['body'] !== '' ? (json_decode($r['body'], true) ?? []) : [];
    }
    throw new RuntimeException("iiko $path failed: unauthorized");
}

/** Сверка справочника (2026-12-13): индекс внешнего меню iiko — только чтение (как iiko-menu-check.js). */
function iiko_index_menu(array $menu, string $menuId, string $menuName): array
{
    $mods = [];
    foreach ($menu['modifiers'] ?? [] as $m) $mods[$m['id']] = ['name' => trim((string)($m['name'] ?? '')), 'price' => $m['sizePrices'][0]['price'] ?? null];
    $items = $groupsIdx = [];
    foreach ($menu['itemsGroups'] ?? $menu['itemCategories'] ?? [] as $grp) {
        foreach ($grp['items'] ?? [] as $it) {
            $mg = [];
            foreach ($it['modifierGroups'] ?? [] as $g) {
                $groupsIdx[$g['id']] = ['name' => trim((string)($g['name'] ?? ''))];
                $mg[] = ['id' => $g['id'], 'name' => trim((string)($g['name'] ?? '')), 'min' => $g['restrictions']['minQuantity'] ?? 0,
                    'modifierIds' => array_map(fn($x) => $x['id'], $g['items'] ?? [])];
            }
            $items[$it['productId']] = [
                'name' => trim((string)($it['name'] ?? '')), 'group' => trim((string)($grp['name'] ?? '')),
                'sizes' => array_map(fn($s) => ['sizeId' => $s['sizeId'] ?? null, 'sizeName' => trim((string)($s['sizeName'] ?? '')), 'price' => $s['price'] ?? null], $it['sizePrices'] ?? []),
                'modifierGroups' => $mg,
            ];
        }
    }
    return ['ok' => true, 'menuId' => $menuId, 'menuName' => $menuName, 'fetchedAt' => gmdate('Y-m-d\TH:i:s.v\Z'),
        'items' => (object)$items, 'modifiers' => (object)$mods, 'modifierGroups' => (object)$groupsIdx];
}

function iiko_menu_check(): array
{
    if (!iiko_configured()) return ['ok' => false, 'error' => 'iiko_not_configured'];
    $org = null;
    foreach (locations() as $l) if (!empty($l['iikoOrganizationId'])) { $org = $l['iikoOrganizationId']; break; }
    if (!$org) return ['ok' => false, 'error' => 'no_organization'];
    try {
        $list = iiko_request('/api/2/menu', [])['externalMenus'] ?? [];
        $wanted = env('IIKO_EXTERNAL_MENU_ID');
        $ext = null;
        if ($wanted !== '') { foreach ($list as $m) if ((string)$m['id'] === (string)$wanted) { $ext = $m; break; } }
        else {
            foreach ($list as $m) if (mb_strtolower(trim((string)$m['name'])) === 'сайт') { $ext = $m; break; }
            $ext ??= $list[0] ?? null;
        }
        if (!$ext) return ['ok' => false, 'error' => 'no_external_menu'];
        $menu = iiko_request('/api/menu/v3/by_id', ['externalMenuId' => (string)$ext['id'], 'organizationId' => $org], 45);
        return iiko_index_menu($menu, (string)$ext['id'], (string)$ext['name']);
    } catch (Throwable $e) {
        return ['ok' => false, 'error' => 'iiko_request_failed', 'details' => mb_substr($e->getMessage(), 0, 300)];
    }
}

function normalize_phone(mixed $raw): ?string
{
    $d = preg_replace('/\D/', '', js_str($raw));
    if (strlen($d) === 11 && $d[0] === '8') return '+7' . substr($d, 1);
    if (strlen($d) === 10) return "+7$d";
    if (strlen($d) >= 8) return "+$d";
    return null;
}

function iiko_missing_mapping(array $o): array
{
    $missing = [];
    if (empty($o['iikoOrganizationId'])) $missing[] = "location {$o['locationId']}: iikoOrganizationId";
    if (empty($o['iikoTerminalGroupId'])) $missing[] = "location {$o['locationId']}: iikoTerminalGroupId";
    if (!empty($o['paidAt']) && cfg()['iiko']['onlinePaymentTypeId'] === '') $missing[] = 'IIKO_ONLINE_PAYMENT_TYPE_ID';
    foreach ($o['validatedLines'] ?? [] as $line) {
        $item = $line['posItem'] ?? [];
        if (empty($item['iikoProductId'])) $missing[] = "product {$line['productId']}: iikoProductId";
        if (!empty($line['selections']) && empty($item['iikoSizeId'])) {
            $last = $line['selections'][count($line['selections']) - 1]['optionId'];
            $missing[] = "product {$line['productId']}: iikoSizeId ($last)";
        }
        foreach ($item['modifiers'] ?? [] as $m) if (empty($m['iikoProductId'])) $missing[] = "modifier {$m['modifierId']}: iikoProductId";
    }
    return $missing;
}

function iiko_delivery_request(array $o): array
{
    $items = array_map(function ($line) {
        $item = $line['posItem'];
        $excluded = $line['excludedIngredientNames'] ?? [];
        $out = ['type' => 'Product', 'productId' => $item['iikoProductId']];
        if (!empty($item['iikoSizeId'])) $out['productSizeId'] = $item['iikoSizeId'];
        $out += [
            'amount' => $item['amount'],
            'price' => !empty($item['iikoPriceOnModifier']) ? 0 : $item['price'],
            'modifiers' => array_map(function ($m) {
                $r = ['productId' => $m['iikoProductId']];
                if (!empty($m['iikoGroupId'])) $r['productGroupId'] = $m['iikoGroupId'];
                return $r + ['amount' => $m['amount'], 'price' => $m['price']];
            }, $item['modifiers']),
        ];
        // Обязательная группа iiko, из которой покупатель ничего не выбрал, — значение по умолчанию (2026-12-13).
        foreach ($item['iikoDefaultModifiers'] ?? [] as $d) {
            $picked = false;
            foreach ($item['modifiers'] as $m) if (($m['iikoGroupId'] ?? null) === $d['groupId']) $picked = true;
            if (!$picked) $out['modifiers'][] = ['productId' => $d['productId'], 'productGroupId' => $d['groupId'], 'amount' => 1, 'price' => !empty($item['iikoPriceOnModifier']) ? $item['price'] : 0];
        }
        if ($excluded) $out['comment'] = 'Без: ' . implode(', ', $excluded);
        return $out;
    }, $o['validatedLines'] ?? []);

    $payments = !empty($o['paidAt']) ? [[
        'paymentTypeKind' => 'External',
        'paymentTypeId' => cfg()['iiko']['onlinePaymentTypeId'],
        'sum' => $o['amountRub'],
        'isProcessedExternally' => true,
        'isFiscalizedExternally' => cfg()['iiko']['fiscalizedExternally'],
    ]] : [];

    $name = trim(js_str($o['customer']['name'] ?? ''));
    $order = [
        'id' => $o['id'],
        'externalNumber' => substr($o['id'], 0, 8),
        'orderServiceType' => $o['fulfillment'] === 'pickup' ? 'DeliveryByClient' : 'DeliveryByCourier',
        'phone' => normalize_phone($o['customer']['phone'] ?? null),
        'customer' => ['type' => 'one-time', 'name' => $name !== '' ? $name : 'Гость'],
    ];
    if (($o['comment'] ?? '') !== '') $order['comment'] = $o['comment'];
    $order['items'] = $items;
    $order['payments'] = $payments;

    return [
        'organizationId' => $o['iikoOrganizationId'],
        'terminalGroupId' => $o['iikoTerminalGroupId'],
        'createOrderSettings' => ['checkStopList' => true, 'transportToFrontTimeout' => 60],
        'order' => $order,
    ];
}

function iiko_submit_once(array $o): array
{
    if (!empty($o['posSubmittedAt']) && !empty($o['posResult']) && empty($o['posLastError'])) return $o['posResult'];
    $missing = iiko_configured() ? iiko_missing_mapping($o) : ['IIKO_API_LOGIN (или IIKO_APP_ID/IIKO_CLIENT_SECRET/IIKO_API_KEY)'];
    if ($missing) {
        return ['stub' => true, 'message' => 'iiko not configured; order NOT sent to kitchen', 'missing' => $missing, 'request' => iiko_delivery_request($o)];
    }
    if ($o['fulfillment'] === 'delivery') throw new RuntimeException('iiko delivery orders are not implemented yet (pickup only)');
    $body = iiko_delivery_request($o);
    if (!$body['order']['phone']) throw new RuntimeException('invalid_phone_for_iiko');
    $resp = iiko_request('/api/1/deliveries/create', $body, 30);
    $info = $resp['orderInfo'] ?? [];
    if (($info['creationStatus'] ?? null) === 'Error') throw new RuntimeException('iiko creation error: ' . json_encode($info['errorInfo'] ?? new stdClass()));
    return ['correlationId' => $resp['correlationId'] ?? null, 'iikoOrderId' => $info['id'] ?? null, 'creationStatus' => $info['creationStatus'] ?? null];
}

// ================= оплата → касса =================

function submit_to_pos_safe(string $orderId): array
{
    if (!can_submit_to_pos(order_get($orderId))) return ['skipped' => true, 'reason' => 'already_submitted_or_in_progress'];
    $lock = order_transition($orderId, [ST_PAID, ST_POS_FAILED], ST_POS_SUBMITTING, ['posSubmitStartedAt' => now_iso()]);
    if (!$lock['ok']) return ['skipped' => true, 'reason' => $lock['reason']];
    try {
        $result = iiko_submit_once(order_get($orderId));
        order_transition($orderId, ST_POS_SUBMITTING, ST_POS_SUBMITTED, ['posResult' => $result, 'posSubmittedAt' => now_iso()]);
        if (($result['creationStatus'] ?? null) === 'Success') {
            order_transition($orderId, ST_POS_SUBMITTED, ST_POS_ACCEPTED, ['posAcceptedAt' => now_iso()]);
        }
        return ['submitted' => true, 'result' => $result];
    } catch (Throwable $e) {
        order_transition($orderId, ST_POS_SUBMITTING, ST_POS_FAILED, ['posLastError' => $e->getMessage()]);
        return ['submitted' => false, 'error' => $e->getMessage()];
    }
}

function maybe_retry_pos(?array $o): void
{
    if ($o && can_submit_to_pos($o)) submit_to_pos_safe($o['id']);
}

function verify_payment(array $payment): array
{
    $orderId = $payment['metadata']['orderId'] ?? null;
    if (!$orderId) return ['ok' => false, 'reason' => 'no_order_id_in_metadata'];
    $remote = yookassa_fetch_payment((string)$payment['id']);
    if ($remote) {
        if (($remote['status'] ?? null) !== 'succeeded') return ['ok' => false, 'reason' => 'payment_not_succeeded'];
        if (($remote['metadata']['orderId'] ?? null) !== $orderId) return ['ok' => false, 'reason' => 'metadata_order_mismatch'];
        return ['ok' => true, 'orderId' => $orderId, 'amountRub' => (float)($remote['amount']['value'] ?? $payment['amount']['value'] ?? 0)];
    }
    // Безопасность (2026-12-14): без ключей ЮKassa проверить платёж нельзя — в production телу
    // вебхука НЕ верим (иначе любой мог бы «оплатить» свой заказ поддельным запросом).
    if (cfg()['nodeEnv'] === 'production') return ['ok' => false, 'reason' => 'yookassa_not_configured'];
    if (($payment['status'] ?? null) !== 'succeeded') return ['ok' => false, 'reason' => 'payment_not_succeeded'];
    return ['ok' => true, 'orderId' => $orderId, 'amountRub' => (float)($payment['amount']['value'] ?? order_get((string)$orderId)['amountRub'] ?? 0)];
}

/** payment.succeeded — единственная точка отправки заказа на кассу. */
function handle_payment_succeeded(array $payment): array
{
    $paymentId = $payment['id'] ?? null;
    if (!$paymentId) return ['handled' => false, 'reason' => 'no_payment_id'];
    $paymentId = (string)$paymentId;

    if (webhook_processed($paymentId)) {
        $existing = order_by_payment($paymentId);
        maybe_retry_pos($existing);
        return ['handled' => true, 'reason' => 'duplicate_webhook', 'orderId' => $existing['id'] ?? null];
    }

    $v = verify_payment($payment);
    if (!$v['ok']) return ['handled' => false, 'reason' => $v['reason']];
    $orderId = (string)$v['orderId'];
    $order = order_get($orderId);
    if (!$order) return ['handled' => false, 'reason' => 'order_not_found'];
    if (!empty($order['paymentId']) && $order['paymentId'] !== $paymentId) return ['handled' => false, 'reason' => 'payment_id_mismatch'];

    $paid = order_transition($orderId, ST_AWAITING_PAYMENT, ST_PAID, ['paidAt' => now_iso(), 'paymentId' => $paymentId, 'paymentAmount' => $v['amountRub']]);
    if (!$paid['ok']) {
        mark_webhook_processed($paymentId);
        maybe_retry_pos($paid['order']);
        return ['handled' => true, 'reason' => 'already_past_payment', 'orderId' => $orderId, 'status' => $paid['order']['status'] ?? null];
    }
    mark_webhook_processed($paymentId);

    if (abs((float)$paid['order']['amountRub'] - (float)$v['amountRub']) >= 0.01) {
        order_transition($orderId, ST_PAID, ST_PAID_CART_INVALID, ['validationError' => 'payment_amount_mismatch']);
        return ['handled' => true, 'reason' => 'amount_mismatch', 'orderId' => $orderId];
    }

    $re = validate_and_price_cart($paid['order']['locationId'], $paid['order']['cartInput']);
    if (!$re['ok']) {
        order_transition($orderId, ST_PAID, ST_PAID_CART_INVALID, ['validationError' => $re['error'], 'validationDetails' => $re['details'] ?? null]);
        return ['handled' => true, 'reason' => 'post_payment_validation_failed', 'orderId' => $orderId];
    }
    // Цена фиксируется при создании заказа (2026-12-14): покупатель оплатил ту сумму, что видел.
    // Если цены успели обновиться из iiko между заказом и оплатой — заказ всё равно уходит на кухню
    // по ценам заказа (= оплаченной сумме), разница только отмечается.
    if (abs($re['amountRub'] - $paid['order']['amountRub']) >= 0.01) {
        order_save(array_merge(order_get($orderId), ['priceChangedSinceOrder' => $re['amountRub'], 'updatedAt' => now_iso()]));
    } else {
        order_save(array_merge(order_get($orderId), ['validatedLines' => $re['lines'], 'amountRub' => $re['amountRub']]));
    }
    return ['handled' => true, 'orderId' => $orderId, 'pos' => submit_to_pos_safe($orderId)];
}
