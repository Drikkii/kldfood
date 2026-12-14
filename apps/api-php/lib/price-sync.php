<?php
/**
 * Синхронизация цен сайта с iiko (2026-12-14) — порт apps/api/src/services/iiko-price-sync.js.
 * Только цены у привязанных к iiko позиций: размеры, блюда без размеров, добавки.
 * Соусы с ценой «на вкусе» (iikoPriceOnModifier) пропускаются. Бэкап меню — data/_backup-menu/,
 * журнал — data/price-sync-log.json. Запуск: админка (POST /admin/menu/iiko-price-sync) и cron
 * хостинга через POST /api/cron/price-sync с заголовком X-Cron-Token (= PRICE_SYNC_TOKEN в .env):
 * так синхронизация идёт от пользователя сайта, как и правки из админки (на Beget у cron другой
 * пользователь — прямой запуск PHP из cron испортил бы права на файлы данных).
 */

declare(strict_types=1);

const PRICE_SYNC_LOG_LIMIT = 300;
const PRICE_SYNC_BACKUP_KEEP = 30;

/** Число из iiko/меню; целое — как int (в JSON без «.0», как у Node). */
function ps_num(mixed $v): int|float|null
{
    if (!is_int($v) && !is_float($v)) return null;
    if (!is_finite((float)$v)) return null;
    return (float)$v == floor((float)$v) ? (int)$v : (float)$v;
}

function ps_valid(mixed $v, bool $allowZero): bool
{
    $n = ps_num($v);
    return $n !== null && ($allowZero ? $n >= 0 : $n > 0);
}

function ps_same(mixed $a, mixed $b): bool
{
    $x = ps_num($a); $y = ps_num($b);
    return $x !== null && $y !== null && abs($x - $y) < 0.001;
}

/** @return array{products: array, changes: array, skipped: array} */
function apply_iiko_prices(array $products, array $menu): array
{
    $items = (array)($menu['items'] ?? []);
    $mods = (array)($menu['modifiers'] ?? []);
    $changes = $skipped = [];

    foreach ($products as &$p) {
        $item = !empty($p['iikoProductId']) ? ($items[$p['iikoProductId']] ?? null) : null;
        $note = function (string $what, mixed $from, mixed $to) use (&$changes, &$p) {
            $changes[] = ['productId' => $p['id'], 'product' => $p['name'] ?? '', 'what' => $what, 'from' => ps_num($from), 'to' => ps_num($to)];
        };

        // 1) Размеры
        $groupsChanged = false;
        foreach ($p['variantGroups'] ?? [] as $gi => $group) {
            foreach ($group['options'] ?? [] as $oi => $o) {
                $optItem = !empty($o['iikoProductId']) ? ($items[$o['iikoProductId']] ?? null) : $item;
                if (!$optItem) continue;
                $size = null;
                if (!empty($o['iikoSizeId'])) {
                    foreach ($optItem['sizes'] as $s) if (($s['sizeId'] ?? null) === $o['iikoSizeId']) { $size = $s; break; }
                } elseif (!empty($o['iikoProductId']) && count($optItem['sizes']) === 1) {
                    $size = $optItem['sizes'][0];
                }
                if (!$size) continue;
                if (!ps_valid($size['price'] ?? null, false)) {
                    $skipped[] = ['productId' => $p['id'], 'product' => $p['name'] ?? '', 'what' => $o['name'] ?? '', 'reason' => 'в iiko нет цены'];
                    continue;
                }
                if (ps_same($size['price'], $o['price'] ?? null)) continue;
                $note((string)($o['name'] ?? ''), $o['price'] ?? null, $size['price']);
                $p['variantGroups'][$gi]['options'][$oi]['price'] = ps_num($size['price']);
                $groupsChanged = true;
            }
        }
        if ($groupsChanged) {
            $all = array_merge(...array_map(fn($g) => $g['options'] ?? [], $p['variantGroups']));
            $prices = array_values(array_filter(array_map(fn($o) => $o['price'] ?? null, $all), fn($x) => ps_valid($x, false)));
            $def = null;
            foreach ($all as $o) if (!empty($o['isDefault'])) { $def = $o; break; }
            $def ??= $p['variantGroups'][0]['options'][0] ?? null;
            if (array_key_exists('priceFrom', $p) && $p['priceFrom'] !== null && $prices) $p['priceFrom'] = ps_num(min($prices));
            if (array_key_exists('basePrice', $p) && $p['basePrice'] !== null && isset($def['price'])) $p['basePrice'] = ps_num($def['price']);
        }

        // 2) Блюдо без размеров
        $hasSizes = false;
        foreach ($p['variantGroups'] ?? [] as $g) if (!empty($g['options'])) { $hasSizes = true; break; }
        if ($item && !$hasSizes && empty($p['iikoPriceOnModifier']) && count($item['sizes']) === 1) {
            $price = $item['sizes'][0]['price'] ?? null;
            $current = $p['basePrice'] ?? $p['priceFrom'] ?? null;
            if (!ps_valid($price, false)) {
                $skipped[] = ['productId' => $p['id'], 'product' => $p['name'] ?? '', 'what' => 'цена', 'reason' => 'в iiko нет цены'];
            } elseif (!ps_same($price, $current)) {
                $note('цена', $current, $price);
                $p['basePrice'] = ps_num($price);
                if (array_key_exists('priceFrom', $p) && $p['priceFrom'] !== null) $p['priceFrom'] = ps_num($price);
            }
        }

        // 3) Добавки — только те, что в iiko есть у этого блюда
        if ($item && empty($p['iikoPriceOnModifier'])) {
            $allowed = [];
            foreach ($item['modifierGroups'] as $g) foreach ($g['modifierIds'] as $mid) $allowed[$mid] = true;
            foreach ($p['modifierGroups'] ?? [] as $gi => $group) {
                foreach ($group['modifiers'] ?? [] as $mi => $m) {
                    $mid = $m['iikoProductId'] ?? null;
                    if (!$mid || empty($allowed[$mid])) continue;
                    $price = $mods[$mid]['price'] ?? null;
                    if (!ps_valid($price, true) || ps_same($price, $m['price'] ?? null)) continue;
                    $note('добавка «' . ($m['name'] ?? '') . '»', $m['price'] ?? null, $price);
                    $p['modifierGroups'][$gi]['modifiers'][$mi]['price'] = ps_num($price);
                }
            }
        }
    }
    unset($p);
    return ['products' => $products, 'changes' => $changes, 'skipped' => $skipped];
}

function price_sync_log_path(): string { return data_path('price-sync-log.json'); }

function price_sync_log(): array
{
    $p = price_sync_log_path();
    if (!is_file($p)) return ['lastRun' => null, 'entries' => []];
    $d = json_decode((string)file_get_contents($p), true);
    return is_array($d) ? $d + ['lastRun' => null, 'entries' => []] : ['lastRun' => null, 'entries' => []];
}

function price_sync_backup(string $raw): void
{
    $dir = data_path('_backup-menu');
    if (!is_dir($dir)) mkdir($dir, 0775, true);
    $stamp = str_replace([':', '.'], '-', now_iso());
    file_put_contents("$dir/menu-before-price-sync-$stamp.json", $raw);
    $old = glob("$dir/menu-before-price-sync-*.json") ?: [];
    sort($old);
    if (count($old) > PRICE_SYNC_BACKUP_KEEP) {
        // Старые не удаляем — переносим в «старые» (правило проекта)
        if (!is_dir("$dir/старые")) mkdir("$dir/старые", 0775, true);
        foreach (array_slice($old, 0, count($old) - PRICE_SYNC_BACKUP_KEEP) as $f) rename($f, "$dir/старые/" . basename($f));
    }
}

/** Перед заказом: синхронизировать, если последняя проверка старше $maxAgeSec. Ошибки не мешают заказу. */
function price_sync_if_stale(int $maxAgeSec): void
{
    if (!iiko_configured()) return;
    $last = price_sync_log()['lastRun']['at'] ?? null;
    if ($last && time() - (int)strtotime($last) < $maxAgeSec) return;
    try {
        price_sync_run('order');
    } catch (Throwable $e) {
        error_log('[kldfood-price-sync] before order: ' . $e->getMessage());
    }
}

/** Полный прогон iiko → цены сайта. $source — 'cron' | 'admin' | 'order'. */
function price_sync_run(string $source = 'admin', bool $dryRun = false): array
{
    $at = now_iso();
    $menu = iiko_menu_check();
    if (!($menu['ok'] ?? false)) {
        if (!$dryRun) store_mutate(price_sync_log_path(), function (&$log) use ($at, $source, $menu) {
            $log['lastRun'] = ['at' => $at, 'source' => $source, 'ok' => false, 'error' => $menu['error'] ?? 'error'];
        }, ['lastRun' => null, 'entries' => []]);
        return ['ok' => false, 'error' => $menu['error'] ?? 'error', 'at' => $at];
    }
    $menu['items'] = (array)$menu['items'];
    $menu['modifiers'] = (array)$menu['modifiers'];

    $result = menu_mutate(function (&$store, &$write) use ($menu, $dryRun) {
        $r = apply_iiko_prices($store['products'], $menu);
        if ($dryRun || !$r['changes']) { $write = false; return $r; }
        price_sync_backup((string)file_get_contents(menu_path()));
        $store['products'] = $r['products'];
        return $r;
    });

    if (!$dryRun) store_mutate(price_sync_log_path(), function (&$log) use ($at, $source, $result, $menu) {
        $log['entries'] = $log['entries'] ?? [];
        if ($result['changes']) {
            array_unshift($log['entries'], ['at' => $at, 'source' => $source, 'changes' => $result['changes']]);
            $log['entries'] = array_slice($log['entries'], 0, PRICE_SYNC_LOG_LIMIT);
        }
        $log['lastRun'] = ['at' => $at, 'source' => $source, 'ok' => true, 'changed' => count($result['changes']),
            'skipped' => count($result['skipped']), 'menuName' => $menu['menuName'] ?? ''];
    }, ['lastRun' => null, 'entries' => []]);

    return ['ok' => true, 'at' => $at, 'menuName' => $menu['menuName'] ?? '', 'changes' => $result['changes'], 'skipped' => $result['skipped']];
}
