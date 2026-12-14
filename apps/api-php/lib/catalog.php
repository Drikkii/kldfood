<?php
/**
 * Точки, витрина меню, серверная проверка корзины.
 * Порт apps/api/src/data/mock-locations.js, services/{catalog,catalog-public,cart-validation,cart-modifiers}.js.
 */

declare(strict_types=1);

/** Точки FIRE FOOD, Калининград. Пока одна — ТРЦ «Европа» (iiko-id из npm run iiko:check, 2026-12-13). */
function locations(): array
{
    return [
        ['id' => 'kgd-europa', 'name' => 'FIRE FOOD · ТРЦ Европа', 'address' => 'ул. Театральная, 30, ТРЦ «Европа»', 'city' => 'Калининград',
            'iikoOrganizationId' => '00000000-0000-0000-0000-000000000001', 'iikoTerminalGroupId' => '00000000-0000-0000-0000-000000000002',
            'pickup' => true, 'delivery' => false, 'workHours' => '10:00–22:00'],
    ];
}

function location_get(mixed $id): ?array
{
    foreach (locations() as $l) if ($l['id'] === $id) return $l;
    return null;
}

/** productId, "productId:optionId" или "productId:mod:modifierId" */
function stop_list(?string $locationId): array
{
    $all = ['loc-2' => ['fries-classic', 'shawarma-chicken:mod:extra-bacon']];
    return array_flip($all[$locationId ?? ''] ?? []);
}

function catalog_for_location(?string $locationId): array
{
    $stopped = stop_list($locationId);
    $products = [];
    foreach (menu_products() as $p) {
        if (!empty($p['hidden'])) continue;
        $p['stopped'] = !empty($p['stopped']) || isset($stopped[$p['id']]);
        if (isset($p['variantGroups'])) {
            $p['variantGroups'] = array_map(function ($g) use ($p, $stopped) {
                $g['options'] = array_map(function ($o) use ($p, $stopped) {
                    $o['stopped'] = !empty($o['stopped']) || isset($stopped[$p['id'] . ':' . $o['id']]);
                    return $o;
                }, $g['options']);
                return $g;
            }, $p['variantGroups']);
        }
        if (isset($p['modifierGroups'])) {
            $p['modifierGroups'] = array_map(function ($g) use ($p, $stopped) {
                $mods = array_values(array_filter($g['modifiers'], fn($m) => empty($m['hidden'])));
                $g['modifiers'] = array_map(function ($m) use ($p, $stopped) {
                    $m['stopped'] = !empty($m['stopped']) || isset($stopped[$p['id'] . ':mod:' . $m['id']]);
                    return $m;
                }, $mods);
                return $g;
            }, $p['modifierGroups']);
        }
        if (isset($p['removableIngredients'])) {
            $p['removableIngredients'] = array_values(array_filter($p['removableIngredients'], fn($r) => empty($r['hidden'])));
        }
        $products[] = $p;
    }
    return [
        'source' => 'local',
        'syncedAt' => now_iso(),
        'locationId' => $locationId,
        'categories' => menu_categories(),
        'products' => $products,
    ];
}

function product_snapshot(?string $locationId, mixed $productId): ?array
{
    foreach (catalog_for_location($locationId)['products'] as $p) if ($p['id'] === $productId) return $p;
    return null;
}

/** Публичный вид товара — без id кассы iiko. */
function to_public_product(array $product): array
{
    unset($product['iikoProductId']);
    $vg = $product['variantGroups'] ?? null;
    $mg = $product['modifierGroups'] ?? null;
    unset($product['variantGroups'], $product['modifierGroups']);
    // Как в JS: поле, которого нет (undefined), в JSON не попадает.
    $pick = function (array $src, array $keys): array {
        $out = [];
        foreach ($keys as $k) if (array_key_exists($k, $src)) $out[$k] = $src[$k];
        return $out;
    };
    if ($vg !== null) {
        $product['variantGroups'] = array_map(fn($g) => $pick($g, ['id', 'name', 'kind', 'required']) + [
            'options' => array_map(function ($o) {
                $stopped = $o['stopped'] ?? false;
                unset($o['iikoSizeId'], $o['iikoProductId'], $o['stopped']);
                $o['stopped'] = $stopped;
                return $o;
            }, $g['options']),
        ], $vg);
    }
    if ($mg !== null) {
        $product['modifierGroups'] = array_map(fn($g) => $pick($g, ['id', 'name']) + ['minPick' => $g['minPick'] ?? 0] + $pick($g, ['maxPick']) + [
            'modifiers' => array_map(function ($m) {
                $stopped = $m['stopped'] ?? false;
                unset($m['iikoProductId'], $m['stopped']);
                $m['stopped'] = $stopped;
                return $m;
            }, $g['modifiers']),
        ], $mg);
    }
    return $product;
}

/** JS Number.isInteger(Number(x)) */
function js_int(mixed $v): ?int
{
    $n = js_number($v);
    if ($n === null || is_bool($v)) return null;
    return (floor($n) == $n) ? (int)$n : null;
}

function resolve_line_modifiers(array $product, int $line, array $input, array &$details): array
{
    $index = [];
    foreach ($product['modifierGroups'] ?? [] as $g) foreach ($g['modifiers'] ?? [] as $m) $index[$m['id']] = ['mod' => $m, 'group' => $g];
    $groups = $product['modifierGroups'] ?? [];

    $allMinZero = true;
    foreach ($groups as $g) if (($g['minPick'] ?? 0) !== 0) $allMinZero = false;
    if (!$input && $allMinZero) return ['ok' => true, 'resolved' => [], 'extrasPerUnit' => 0, 'posModifiers' => []];

    $qty = [];
    foreach ($input as $row) {
        $row = is_array($row) ? $row : [];
        $mq = js_int($row['quantity'] ?? null);
        $mid = $row['modifierId'] ?? null;
        if ($mq === null || $mq < 1) { $details[] = ['index' => $line, 'code' => 'invalid_modifier_qty', 'modifierId' => $mid]; return ['ok' => false]; }
        $entry = is_string($mid) ? ($index[$mid] ?? null) : null;
        if (!$entry) { $details[] = ['index' => $line, 'code' => 'invalid_modifier', 'modifierId' => $mid]; return ['ok' => false]; }
        $mod = $entry['mod'];
        if (!empty($mod['stopped'])) { $details[] = ['index' => $line, 'code' => 'modifier_stop_list', 'modifierId' => $mod['id']]; return ['ok' => false]; }
        $max = $mod['maxQuantity'] ?? 9;
        $nextQ = ($qty[$mod['id']] ?? 0) + $mq;
        if ($nextQ > $max) { $details[] = ['index' => $line, 'code' => 'modifier_max_quantity', 'modifierId' => $mod['id'], 'max' => $max]; return ['ok' => false]; }
        $qty[$mod['id']] = $nextQ;
    }

    $picks = [];
    $resolved = [];
    $pos = [];
    $extras = 0;
    foreach ($qty as $mid => $q) {
        ['mod' => $mod, 'group' => $g] = $index[$mid];
        $picks[$g['id']] = ($picks[$g['id']] ?? 0) + $q;
        $extras += $mod['price'] * $q;
        $resolved[] = ['modifierId' => $mod['id'], 'name' => $mod['name'], 'groupId' => $g['id'], 'groupName' => $g['name'],
            'quantity' => $q, 'unitPrice' => $mod['price'], 'lineExtra' => $mod['price'] * $q];
        $pos[] = ['modifierId' => $mod['id'], 'iikoProductId' => $mod['iikoProductId'] ?? null, 'iikoGroupId' => $g['iikoGroupId'] ?? null,
            'amount' => $q, 'price' => $mod['price']];
    }
    foreach ($groups as $g) {
        $picked = $picks[$g['id']] ?? 0;
        $min = $g['minPick'] ?? 0;
        $max = $g['maxPick'] ?? 99;
        if ($picked < $min) { $details[] = ['index' => $line, 'code' => 'modifier_min_pick', 'groupId' => $g['id'], 'min' => $min]; return ['ok' => false]; }
        if ($picked > $max) { $details[] = ['index' => $line, 'code' => 'modifier_max_pick', 'groupId' => $g['id'], 'max' => $max]; return ['ok' => false]; }
    }
    return ['ok' => true, 'resolved' => $resolved, 'extrasPerUnit' => $extras, 'posModifiers' => $pos];
}

/** Цены и сумму считает только сервер; клиентские цены игнорируются. */
function validate_and_price_cart(string $locationId, mixed $rawItems): array
{
    if (!is_list_array($rawItems) || !$rawItems) return ['ok' => false, 'error' => 'empty_cart'];
    $lines = [];
    $details = [];
    foreach ($rawItems as $i => $item) {
        $item = is_array($item) ? $item : [];
        $quantity = js_int($item['quantity'] ?? null);
        if ($quantity === null || $quantity < 1 || $quantity > 99) { $details[] = ['index' => $i, 'code' => 'invalid_quantity']; continue; }
        $product = product_snapshot($locationId, $item['productId'] ?? null);
        if (!$product) { $details[] = ['index' => $i, 'code' => 'product_not_found', 'productId' => $item['productId'] ?? null]; continue; }
        if (!empty($product['stopped'])) { $details[] = ['index' => $i, 'code' => 'product_stop_list', 'productId' => $item['productId']]; continue; }

        $groups = $product['variantGroups'] ?? [];
        $selInput = is_list_array($item['selections'] ?? null) ? $item['selections'] : [];
        $resolvedSel = [];
        $baseUnit = $product['basePrice'] ?? null;
        $invalid = false;
        foreach ($groups as $g) {
            $picked = null;
            foreach ($selInput as $s) if (is_array($s) && ($s['groupId'] ?? null) === $g['id']) { $picked = $s; break; }
            $optionId = $picked['optionId'] ?? null;
            if ($optionId === null) {
                foreach ($g['options'] as $o) if (!empty($o['isDefault'])) { $optionId = $o['id']; break; }
                $optionId ??= $g['options'][0]['id'] ?? null;
            }
            $option = null;
            foreach ($g['options'] as $o) if ($o['id'] === $optionId) { $option = $o; break; }
            if (!$option) { $details[] = ['index' => $i, 'code' => 'invalid_variant', 'groupId' => $g['id']]; $invalid = true; break; }
            if (!empty($option['stopped'])) { $details[] = ['index' => $i, 'code' => 'variant_stop_list', 'optionId' => $option['id']]; $invalid = true; break; }
            $resolvedSel[] = ['groupId' => $g['id'], 'groupName' => $g['name'], 'optionId' => $option['id'], 'optionName' => $option['name']];
            $baseUnit = $option['price'];
        }
        if ($invalid) continue;
        if ($baseUnit === null) {
            $details[] = ['index' => $i, 'code' => ($product['priceFrom'] ?? null) !== null ? 'variant_required' : 'price_unavailable', 'productId' => $product['id']];
            continue;
        }

        $modResult = resolve_line_modifiers($product, $i, is_list_array($item['modifiers'] ?? null) ? $item['modifiers'] : [], $details);
        if (!$modResult['ok']) continue;

        $excludedIds = is_list_array($item['excludedIngredientIds'] ?? null) ? $item['excludedIngredientIds'] : [];
        $excluded = array_values(array_filter($product['removableIngredients'] ?? [], fn($r) => in_array($r['id'], $excludedIds, true)));

        $selected = $resolvedSel ? $resolvedSel[count($resolvedSel) - 1] : null;
        $optSnap = null;
        if ($selected) foreach ($groups as $g) foreach ($g['options'] as $o) if ($o['id'] === $selected['optionId']) { $optSnap = $o; break 2; }

        $unitPrice = $baseUnit + $modResult['extrasPerUnit'];
        $lines[] = [
            'productId' => $product['id'],
            'name' => $product['name'],
            'quantity' => $quantity,
            'unitPrice' => clean_num($unitPrice),
            'lineTotal' => clean_num(round($unitPrice * $quantity * 100) / 100),
            'selections' => $resolvedSel,
            'modifiers' => $modResult['resolved'],
            'excludedIngredientIds' => array_map(fn($r) => $r['id'], $excluded),
            'excludedIngredientNames' => array_map(fn($r) => $r['name'], $excluded),
            'posItem' => [
                'iikoProductId' => $optSnap['iikoProductId'] ?? $product['iikoProductId'] ?? null,
                'iikoSizeId' => $optSnap['iikoSizeId'] ?? null,
                'amount' => $quantity,
                'price' => $baseUnit,
                'modifiers' => $modResult['posModifiers'],
                'iikoDefaultModifiers' => $product['iikoDefaultModifiers'] ?? [],
                'iikoPriceOnModifier' => !empty($product['iikoPriceOnModifier']),
            ],
        ];
    }
    if ($details) return ['ok' => false, 'error' => 'cart_validation_failed', 'details' => $details];
    $sum = 0;
    foreach ($lines as $l) $sum += $l['lineTotal'];
    $amount = clean_num(round($sum * 100) / 100);
    if ($amount <= 0) return ['ok' => false, 'error' => 'invalid_amount'];
    return ['ok' => true, 'lines' => $lines, 'amountRub' => $amount];
}

/** Актуальные цены по строкам корзины (2026-12-14); недоступные строки — ok=false. Как quoteCart в Node. */
function quote_cart(string $locationId, array $items): array
{
    $lines = [];
    $sum = 0.0;
    foreach (array_values($items) as $i => $item) {
        $one = validate_and_price_cart($locationId, [$item]);
        if (!$one['ok']) { $lines[] = ['index' => $i, 'ok' => false, 'code' => $one['details'][0]['code'] ?? $one['error']]; continue; }
        $l = $one['lines'][0];
        $lines[] = ['index' => $i, 'ok' => true, 'unitPrice' => $l['unitPrice'], 'lineTotal' => $l['lineTotal']];
        $sum += $l['lineTotal'];
    }
    return ['lines' => $lines, 'amountRub' => round($sum, 2)];
}
