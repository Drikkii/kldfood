<?php
/**
 * Меню: хранилище (menu-seed.json), авто-размеры/объёмы, справочник id iiko.
 * Порт apps/api/src/services/{menu-store,product-size-sync,iiko-directory}.js — логика 1:1.
 */

declare(strict_types=1);

const SIZE_CATEGORY_IDS = ['cat-shawarma', 'cat-doner', 'cat-lavash-dogs'];
const EXTRAS_GROUP_ID = 'extras';
const PLACEHOLDER_PRODUCT_IMAGE = 'images/products/lavashdog-sausage.webp?v=1788463297232';

// ================= product-size-sync =================

function is_size_group(?array $g): bool { return $g && (($g['kind'] ?? null) === 'size' || ($g['id'] ?? null) === 'size'); }
function is_volume_group(?array $g): bool { return $g && (($g['kind'] ?? null) === 'volume' || ($g['id'] ?? null) === 'volume'); }

function option_weight(int|float|null $base, int $offset = 0): array
{
    if ($base === null) return [];
    return ['weightGrams' => $base + $offset, 'weightDelta' => $offset];
}

function build_size_group(int|float $basePrice, int|float|null $baseWeight, bool $includeMega = true): array
{
    $step = 30;
    $options = [
        array_merge(['id' => 'mini', 'name' => 'Мини', 'iconKey' => 'mini', 'price' => $basePrice], option_weight($baseWeight, 0), ['priceDelta' => 0]),
        array_merge(['id' => 'standard', 'name' => 'Стандарт', 'iconKey' => 'standard', 'price' => $basePrice + $step], option_weight($baseWeight, $step), ['priceDelta' => $step, 'isDefault' => true]),
    ];
    if ($includeMega) {
        $options[] = array_merge(['id' => 'mega', 'name' => 'Мега', 'iconKey' => 'mega', 'price' => $basePrice + $step * 2], option_weight($baseWeight, $step * 2), ['priceDelta' => $step * 2]);
    }
    return ['id' => 'size', 'name' => 'Размер', 'kind' => 'size', 'required' => true, 'options' => $options];
}

function build_lavash_size_group(int|float $basePrice, int|float|null $baseWeight): array
{
    $step = 30;
    return ['id' => 'size', 'name' => 'Размер', 'kind' => 'size', 'required' => true, 'options' => [
        array_merge(['id' => 'standard', 'name' => '1 сосиска', 'iconKey' => 'standard', 'price' => $basePrice], option_weight($baseWeight, 0), ['priceDelta' => 0, 'isDefault' => true]),
        array_merge(['id' => 'mega', 'name' => '2 сосиски', 'iconKey' => 'mega', 'price' => $basePrice + $step], option_weight($baseWeight, $step), ['priceDelta' => $step]),
    ]];
}

/** JS: x > 0 для значения из патча (строки сравниваются как числа). */
function gt0(mixed $v): bool { $n = js_number($v); return $n !== null && $n > 0; }

function apply_quantity_fields(array $product, array $patch): array
{
    $next = $product;
    if (array_key_exists('pieceCount', $patch)) {
        $pc = $patch['pieceCount'];
        if ($pc === null || !gt0($pc)) unset($next['pieceCount']);
        else $next['pieceCount'] = (int)round((float)js_number($pc));
    }
    if (array_key_exists('weightGrams', $patch)) {
        $w = max(0, num0($patch['weightGrams']));
        if ($w > 0) $next['weightGrams'] = $w; else unset($next['weightGrams']);
    }
    if (array_key_exists('quantityUnit', $patch)) {
        if (!$patch['quantityUnit']) unset($next['quantityUnit']); else $next['quantityUnit'] = $patch['quantityUnit'];
    }
    if (array_key_exists('pieceCount', $patch) && gt0($patch['pieceCount'])) {
        unset($next['weightGrams']);
        $next['quantityUnit'] = 'pcs';
    }
    if (array_key_exists('weightGrams', $patch) && gt0($patch['weightGrams'])) unset($next['pieceCount']);
    return $next;
}

function sync_volume_variants(array $product): array
{
    $basePrice = $product['priceFrom'] ?? $product['basePrice'] ?? null;
    if ($basePrice === null) return $product;
    $groups = $product['variantGroups'] ?? [];
    $vi = -1;
    foreach ($groups as $i => $g) if (is_volume_group($g)) { $vi = $i; break; }
    if ($vi < 0) return $product;
    $vg = $groups[$vi];
    $def = null;
    foreach ($vg['options'] as $o) if (!empty($o['isDefault'])) { $def = $o; break; }
    $def ??= $vg['options'][0] ?? null;
    $anchor = $def['price'] ?? $basePrice;
    $vg['options'] = array_map(fn($o) => array_merge($o, ['price' => $basePrice + (($o['price'] ?? $anchor) - $anchor)]), $vg['options']);
    $groups[$vi] = $vg;
    return array_merge($product, ['priceFrom' => $basePrice, 'basePrice' => $basePrice, 'variantGroups' => $groups]);
}

function pick_iiko_option_ids(?array $src): array
{
    $ids = [];
    $s = normalize_iiko_id($src['iikoSizeId'] ?? null);
    $p = normalize_iiko_id($src['iikoProductId'] ?? null);
    if ($s) $ids['iikoSizeId'] = $s;
    if ($p) $ids['iikoProductId'] = $p;
    return $ids;
}

function sync_size_variants(array $product): array
{
    if (!empty($product['customSizeVariants'])) return $product;
    if (!in_array($product['categoryId'] ?? '', SIZE_CATEGORY_IDS, true)) return $product;
    $basePrice = $product['priceFrom'] ?? $product['basePrice'] ?? null;
    if ($basePrice === null) return $product;
    $baseWeight = $product['weightGrams'] ?? null;
    $sg = ($product['categoryId'] === 'cat-lavash-dogs')
        ? build_lavash_size_group($basePrice, $baseWeight)
        : build_size_group($basePrice, $baseWeight, $product['categoryId'] !== 'cat-doner');
    $others = array_values(array_filter($product['variantGroups'] ?? [], fn($g) => !is_size_group($g)));
    $prev = null;
    foreach ($product['variantGroups'] ?? [] as $g) if (is_size_group($g)) { $prev = $g; break; }
    $sg['options'] = array_map(function ($o) use ($prev) {
        $old = null;
        foreach ($prev['options'] ?? [] as $po) if (($po['id'] ?? null) === $o['id']) { $old = $po; break; }
        return array_merge($o, pick_iiko_option_ids($old));
    }, $sg['options']);
    return array_merge($product, ['priceFrom' => $basePrice, 'basePrice' => $basePrice, 'variantGroups' => [...$others, $sg]]);
}

function sync_variants(array $product): array { return sync_volume_variants(sync_size_variants($product)); }

function normalize_iiko_id(mixed $v): ?string
{
    $t = trim(js_str($v));
    return $t !== '' ? $t : null;
}

/** undefined (нет ключа) — не трогать; пусто — удалить. */
function set_iiko_id(array $target, string $key, array $patch, string $patchKey): array
{
    if (!array_key_exists($patchKey, $patch)) return $target;
    $n = normalize_iiko_id($patch[$patchKey]);
    if ($n) $target[$key] = $n; else unset($target[$key]);
    return $target;
}

function set_iiko_id_value(array $target, string $key, mixed $value, bool $present): array
{
    return $present ? set_iiko_id($target, $key, ['v' => $value], 'v') : $target;
}

function build_manual_size_options(array $rows): array
{
    $options = [];
    foreach ($rows as $row) {
        if (!is_array($row) || trim(js_str($row['name'] ?? '')) === '') continue;
        $pc = max(0, num0($row['pieceCount'] ?? null));
        $w = max(0, num0($row['weightGrams'] ?? null));
        $rid = trim(js_str($row['id'] ?? ''));
        $o = ['id' => $rid !== '' ? $rid : short_id('opt'), 'name' => trim(js_str($row['name'])), 'price' => max(0, num0($row['price'] ?? null))];
        if ($pc > 0) { $o['pieceCount'] = (int)round($pc); $o['quantityUnit'] = 'pcs'; }
        elseif ($w > 0) { $o['weightGrams'] = $w; $o['quantityUnit'] = ($row['quantityUnit'] ?? null) === 'ml' ? 'ml' : 'g'; }
        if (!empty($row['iconKey'])) $o['iconKey'] = $row['iconKey'];
        if (!empty($row['isDefault'])) $o['isDefault'] = true;
        $options[] = array_merge($o, pick_iiko_option_ids($row));
    }
    if ($options && !array_filter($options, fn($o) => !empty($o['isDefault']))) {
        $options[intdiv(count($options), 2)]['isDefault'] = true;
    }
    return $options;
}

function apply_product_patch(array $product, array $p): array
{
    $next = $product;
    if (array_key_exists('name', $p)) { $n = trim(js_str($p['name'])); $next['name'] = $n !== '' ? $n : $product['name']; }
    if (array_key_exists('description', $p)) $next['description'] = trim(js_str($p['description']));
    if (array_key_exists('priceFrom', $p)) $next['priceFrom'] = js_number($p['priceFrom']);
    if (array_key_exists('basePrice', $p)) $next['basePrice'] = js_number($p['basePrice']);
    if (array_key_exists('imageUrl', $p)) $next['imageUrl'] = $p['imageUrl'];
    if (array_key_exists('hidden', $p)) $next['hidden'] = (bool)$p['hidden'];
    if (array_key_exists('subcategoryId', $p)) {
        $sub = trim(js_str($p['subcategoryId'] ?? ''));
        if ($sub !== '') $next['subcategoryId'] = $sub; else unset($next['subcategoryId']);
    }
    $next = set_iiko_id($next, 'iikoProductId', $p, 'iikoProductId');

    if (array_key_exists('iikoModifierGroupId', $p) && !empty($next['modifierGroups'])) {
        $next['modifierGroups'] = array_map(
            fn($g) => ($g['id'] ?? null) === EXTRAS_GROUP_ID ? set_iiko_id($g, 'iikoGroupId', $p, 'iikoModifierGroupId') : $g,
            $next['modifierGroups'],
        );
    }

    if (array_key_exists('weightGrams', $p) || array_key_exists('pieceCount', $p) || array_key_exists('quantityUnit', $p)) {
        $next = apply_quantity_fields($next, $p);
    }

    if (array_key_exists('priceFrom', $p)) $next['basePrice'] = js_number($p['priceFrom']);

    if (is_list_array($p['sizeVariants'] ?? null)) {
        $prevOpts = [];
        foreach ($next['variantGroups'] ?? [] as $g) if (is_size_group($g)) { $prevOpts = $g['options'] ?? []; break; }
        $rows = array_map(function ($row) use ($prevOpts) {
            $row = is_array($row) ? $row : [];
            $prev = null;
            foreach ($prevOpts as $o) if (($o['id'] ?? null) === ($row['id'] ?? null)) { $prev = $o; break; }
            $row['iikoSizeId'] = array_key_exists('iikoSizeId', $row) ? $row['iikoSizeId'] : ($prev['iikoSizeId'] ?? null);
            $row['iikoProductId'] = array_key_exists('iikoProductId', $row) ? $row['iikoProductId'] : ($prev['iikoProductId'] ?? null);
            return $row;
        }, $p['sizeVariants']);
        $options = build_manual_size_options($rows);
        $others = array_values(array_filter($next['variantGroups'] ?? [], fn($g) => !is_size_group($g)));
        $next['customSizeVariants'] = true;
        $next['variantGroups'] = $options
            ? [...$others, ['id' => 'size', 'name' => 'Размер', 'kind' => 'size', 'required' => true, 'options' => $options]]
            : $others;
    }

    if (is_assoc_array($p['variantIikoIds'] ?? null) && $p['variantIikoIds'] !== []) {
        $map = $p['variantIikoIds'];
        $next['variantGroups'] = array_map(function ($g) use ($map) {
            $g['options'] = array_map(function ($o) use ($map) {
                $ids = $map[$o['id']] ?? null;
                if (!is_array($ids)) return $o;
                $o = set_iiko_id($o, 'iikoSizeId', $ids, 'iikoSizeId');
                return set_iiko_id($o, 'iikoProductId', $ids, 'iikoProductId');
            }, $g['options']);
            return $g;
        }, $next['variantGroups'] ?? []);
    }

    if (($p['sizeVariantsAuto'] ?? null) === true) unset($next['customSizeVariants']);

    return sync_variants($next);
}

function build_new_product(array $in): array
{
    $price = max(0, num0($in['price'] ?? $in['priceFrom'] ?? $in['basePrice'] ?? null));
    $pc = max(0, num0($in['pieceCount'] ?? null));
    $w = max(0, num0($in['weightGrams'] ?? null));
    $unit = $in['quantityUnit'] ?? ($pc > 0 ? 'pcs' : ($w > 0 ? 'g' : null));
    $base = [
        'id' => $in['id'],
        'categoryId' => $in['categoryId'],
        'name' => trim_or($in['name'] ?? null, 'Новый товар'),
        'description' => is_string($in['description'] ?? null) ? trim($in['description']) : '',
    ];
    if ($price > 0) { $base['priceFrom'] = $price; $base['basePrice'] = $price; }
    $base['imageUrl'] = $in['imageUrl'] ?? PLACEHOLDER_PRODUCT_IMAGE;
    if ($id = normalize_iiko_id($in['iikoProductId'] ?? null)) $base['iikoProductId'] = $id;
    $qp = [];
    if ($pc > 0) $qp = ['pieceCount' => $pc, 'quantityUnit' => 'pcs'];
    if ($w > 0) $qp = array_merge($qp, ['weightGrams' => $w, 'quantityUnit' => $unit === 'ml' ? 'ml' : 'g']);
    return sync_variants(apply_quantity_fields($base, $qp));
}

// ================= iiko-directory =================

function normalize_name(mixed $name): string
{
    $s = mb_strtolower(trim(js_str($name)));
    return preg_replace('/\s+/u', ' ', str_replace('ё', 'е', $s)) ?? $s;
}

function modifier_key(array $m): string { return normalize_name($m['name'] ?? ''); }
function modifier_group_key(array $g): string { return normalize_name($g['name'] ?? ''); }
function variant_key(array $g, array $o): string { return ($g['kind'] ?? $g['id'] ?? '') . ':' . $o['id'] . ':' . normalize_name($o['name'] ?? ''); }

/*
 * Обновлено 2026-12-13 (как iiko-directory.js): справочник делится ПО КАТЕГОРИЯМ, копии с разными id
 * не склеиваются. Ключ строки: «категория | ключ позиции | текущий id».
 */
function directory_key(?string $categoryId, string $baseKey, mixed $iikoId): string
{
    return ($categoryId ?? '') . '|' . $baseKey . '|' . (normalize_iiko_id($iikoId) ?? '');
}

function dir_add(array &$map, string $key, array $init, ?array $product, mixed $iikoId, bool $hidden): void
{
    if (!isset($map[$key])) $map[$key] = array_merge(['key' => $key], $init, ['products' => [], 'usedIn' => 0, 'hiddenCount' => 0, 'id' => normalize_iiko_id($iikoId) ?? '']);
    $map[$key]['usedIn']++;
    if ($hidden) $map[$key]['hiddenCount']++;
    if ($product) {
        $seen = false;
        foreach ($map[$key]['products'] as $pp) if ($pp['id'] === $product['id']) { $seen = true; break; }
        if (!$seen) $map[$key]['products'][] = $product;
    }
}

function dir_product_ref(array $p, array $extra = []): array
{
    $r = ['id' => $p['id'], 'name' => $p['name'], 'hidden' => !empty($p['hidden'])];
    if (normalize_iiko_id($p['iikoProductId'] ?? null)) $r['iikoProductId'] = $p['iikoProductId'];
    return $r + $extra;
}

function dir_sort(array &$list, array $order): void
{
    $coll = class_exists('Collator') ? new Collator('ru_RU') : null;
    usort($list, function ($a, $b) use ($order, $coll) {
        $c = ($order[$a['categoryId']] ?? 999) <=> ($order[$b['categoryId']] ?? 999);
        if ($c !== 0) return $c;
        $n = $coll ? $coll->compare($a['name'], $b['name']) : strcmp(mb_strtolower($a['name']), mb_strtolower($b['name']));
        return $n !== 0 ? $n : strcmp($a['key'], $b['key']);
    });
}

function dir_list(array $map, string $idField, array $order): array
{
    $out = [];
    foreach ($map as $e) {
        $e[$idField] = $e['id'];
        $e['onlyHidden'] = $e['hiddenCount'] === $e['usedIn'];
        unset($e['id'], $e['hiddenCount']);
        $out[] = $e;
    }
    dir_sort($out, $order);
    return $out;
}

function build_iiko_directory(array $products, array $categories = []): array
{
    $names = [];
    foreach ($categories as $c) $names[$c['id']] = $c['name'];
    usort($categories, fn($a, $b) => ($a['sort'] ?? 0) <=> ($b['sort'] ?? 0));
    $order = [];
    foreach ($categories as $i => $c) $order[$c['id']] = $i;
    $cat = fn($p) => ['categoryId' => $p['categoryId'] ?? '', 'categoryName' => $names[$p['categoryId'] ?? ''] ?? ($p['categoryId'] ?? '')];

    $mods = $groups = $variants = $dishes = [];
    foreach ($products as $p) {
        $ph = !empty($p['hidden']);
        $hasSizes = false;
        foreach ($p['variantGroups'] ?? [] as $g) if (count($g['options'] ?? []) > 1 || ($g['kind'] ?? null) === 'size') $hasSizes = true;
        $d = ['key' => $p['id'], 'name' => $p['name']] + $cat($p) + [
            'hidden' => $ph,
            'iikoProductId' => normalize_iiko_id($p['iikoProductId'] ?? null) ?? '',
        ];
        if (!empty($p['iikoPriceOnModifier'])) $d['priceOnModifier'] = true;
        $d['price'] = $p['basePrice'] ?? $p['priceFrom'] ?? null;
        $d['hasSizes'] = $hasSizes;
        $dishes[] = $d;
        foreach ($p['modifierGroups'] ?? [] as $g) {
            dir_add($groups, directory_key($p['categoryId'] ?? null, modifier_group_key($g), $g['iikoGroupId'] ?? null),
                ['name' => $g['name']] + $cat($p), dir_product_ref($p), $g['iikoGroupId'] ?? null, $ph);
            foreach ($g['modifiers'] as $m) {
                dir_add($mods, directory_key($p['categoryId'] ?? null, modifier_key($m), $m['iikoProductId'] ?? null),
                    ['name' => trim($m['name']), 'groupName' => $g['name']] + $cat($p), dir_product_ref($p, ['price' => $m['price'] ?? 0]),
                    $m['iikoProductId'] ?? null, $ph || !empty($m['hidden']));
            }
        }
        foreach ($p['variantGroups'] ?? [] as $g) {
            foreach ($g['options'] as $o) {
                dir_add($variants, directory_key($p['categoryId'] ?? null, variant_key($g, $o), $o['iikoSizeId'] ?? null),
                    ['name' => $o['name'], 'groupName' => $g['name']] + $cat($p), dir_product_ref($p, ['price' => $o['price'] ?? null]),
                    $o['iikoSizeId'] ?? null, $ph);
            }
        }
    }
    dir_sort($dishes, $order);
    return [
        'dishes' => $dishes,
        'modifiers' => dir_list($mods, 'iikoProductId', $order),
        'modifierGroups' => dir_list($groups, 'iikoGroupId', $order),
        'variants' => dir_list($variants, 'iikoSizeId', $order),
    ];
}

function apply_iiko_directory(array $products, array $patch): array
{
    $dishes = is_array($patch['dishes'] ?? null) ? $patch['dishes'] : [];
    $mods = is_array($patch['modifiers'] ?? null) ? $patch['modifiers'] : [];
    $groups = is_array($patch['modifierGroups'] ?? null) ? $patch['modifierGroups'] : [];
    $variants = is_array($patch['variants'] ?? null) ? $patch['variants'] : [];
    return array_map(function ($p) use ($dishes, $mods, $groups, $variants) {
        $cid = $p['categoryId'] ?? null;
        $p = set_iiko_id_value($p, 'iikoProductId', $dishes[$p['id']] ?? null, array_key_exists($p['id'], $dishes));
        if (isset($p['modifierGroups'])) {
            $p['modifierGroups'] = array_map(function ($g) use ($mods, $groups, $cid) {
                $gk = directory_key($cid, modifier_group_key($g), $g['iikoGroupId'] ?? null);
                $g['modifiers'] = array_map(function ($m) use ($mods, $cid) {
                    $k = directory_key($cid, modifier_key($m), $m['iikoProductId'] ?? null);
                    return set_iiko_id_value($m, 'iikoProductId', $mods[$k] ?? null, array_key_exists($k, $mods));
                }, $g['modifiers']);
                return set_iiko_id_value($g, 'iikoGroupId', $groups[$gk] ?? null, array_key_exists($gk, $groups));
            }, $p['modifierGroups']);
        }
        if (isset($p['variantGroups'])) {
            $p['variantGroups'] = array_map(function ($g) use ($variants, $cid) {
                $g['options'] = array_map(function ($o) use ($g, $variants, $cid) {
                    $k = directory_key($cid, variant_key($g, $o), $o['iikoSizeId'] ?? null);
                    return set_iiko_id_value($o, 'iikoSizeId', $variants[$k] ?? null, array_key_exists($k, $variants));
                }, $g['options']);
                return $g;
            }, $p['variantGroups']);
        }
        return $p;
    }, $products);
}

function find_known_modifier_iiko_id(array $products, mixed $name, ?string $categoryId = null): ?string
{
    $key = normalize_name($name);
    // Сначала та же категория: в iiko «Курица дополнительно» у шаурмы и у денера — разные позиции.
    if ($categoryId !== null) {
        usort($products, fn($a, $b) => (int)(($a['categoryId'] ?? null) !== $categoryId) <=> (int)(($b['categoryId'] ?? null) !== $categoryId));
    }
    foreach ($products as $p) foreach ($p['modifierGroups'] ?? [] as $g) foreach ($g['modifiers'] as $m) {
        if (modifier_key($m) === $key && normalize_iiko_id($m['iikoProductId'] ?? null)) return $m['iikoProductId'];
    }
    return null;
}

function find_known_variant_iiko_id(array $products, array $group, array $option): ?string
{
    $key = variant_key($group, $option);
    foreach ($products as $p) foreach ($p['variantGroups'] ?? [] as $g) foreach ($g['options'] as $o) {
        if (variant_key($g, $o) === $key && normalize_iiko_id($o['iikoSizeId'] ?? null)) return $o['iikoSizeId'];
    }
    return null;
}

// ================= menu-store =================

function menu_path(): string { return data_path('menu-seed.json'); }
function menu_read(): array { return store_read(menu_path()); }

function sort_products(array $products): array
{
    usort($products, function ($a, $b) {
        if ($a['categoryId'] !== $b['categoryId']) return strcmp($a['categoryId'], $b['categoryId']);
        $sa = $a['sort'] ?? PHP_INT_MAX;
        $sb = $b['sort'] ?? PHP_INT_MAX;
        if ($sa != $sb) return $sa <=> $sb;
        return strcmp($a['id'], $b['id']);
    });
    return $products;
}

function menu_categories(?array $store = null): array
{
    $cats = ($store ?? menu_read())['categories'];
    usort($cats, fn($a, $b) => ($a['sort'] ?? 0) <=> ($b['sort'] ?? 0));
    return $cats;
}

function menu_products(?string $categoryId = null): array
{
    $products = menu_read()['products'];
    if ($categoryId) $products = array_values(array_filter($products, fn($p) => $p['categoryId'] === $categoryId));
    return array_map('sync_variants', sort_products($products));
}

function menu_catalog(): array
{
    $store = menu_read();
    return ['categories' => menu_categories($store), 'products' => array_map('sync_variants', sort_products($store['products']))];
}

function menu_category(string $id): ?array
{
    foreach (menu_categories() as $c) if ($c['id'] === $id) return $c;
    return null;
}

function menu_product(string $id): ?array
{
    foreach (menu_read()['products'] as $p) if ($p['id'] === $id) return sync_variants($p);
    return null;
}

/** Изменить меню под замком: $fn(&$store, &$write) → результат. */
function menu_mutate(callable $fn): mixed { return store_mutate(menu_path(), $fn); }

function category_create(array $in): array
{
    return menu_mutate(function (&$store) use ($in) {
        $max = 0;
        foreach ($store['categories'] as $c) $max = max($max, $c['sort'] ?? 0);
        $cat = ['id' => short_id('cat'), 'name' => trim_or($in['name'] ?? null, 'Новая категория'), 'sort' => $max + 1, 'imageUrl' => null];
        $store['categories'][] = $cat;
        return $cat;
    });
}

/** Подкатегории внутри категории (как normalizeSubcategories в Node). */
function normalize_subcategories(mixed $list): array
{
    if (!is_array($list)) return [];
    $seen = [];
    $out = [];
    foreach ($list as $row) {
        if (!is_array($row)) continue;
        $name = trim(js_str($row['name'] ?? ''));
        if ($name === '') continue;
        $id = trim(js_str($row['id'] ?? ''));
        if ($id === '' || isset($seen[$id])) $id = short_id('sub');
        $seen[$id] = true;
        $out[] = ['id' => $id, 'name' => $name, 'sort' => count($out) + 1];
    }
    return $out;
}

function category_update(string $id, array $p): ?array
{
    return menu_mutate(function (&$store, &$write) use ($id, $p) {
        $i = find_index($store['categories'], $id);
        if ($i < 0) { $write = false; return null; }
        $cur = $store['categories'][$i];
        if (array_key_exists('name', $p)) { $n = trim(js_str($p['name'])); $cur['name'] = $n !== '' ? $n : $cur['name']; }
        if (array_key_exists('sort', $p)) $cur['sort'] = js_number($p['sort']);
        if (array_key_exists('imageUrl', $p)) $cur['imageUrl'] = $p['imageUrl'];
        if (array_key_exists('subcategories', $p)) {
            $subs = normalize_subcategories($p['subcategories']);
            if ($subs) $cur['subcategories'] = $subs; else unset($cur['subcategories']);
        }
        $store['categories'][$i] = $cur;
        return $cur;
    });
}

function category_delete(string $id): array
{
    return menu_mutate(function (&$store, &$write) use ($id) {
        foreach ($store['products'] as $p) if ($p['categoryId'] === $id) { $write = false; return ['error' => 'category_has_products']; }
        $i = find_index($store['categories'], $id);
        if ($i < 0) { $write = false; return ['error' => 'category_not_found']; }
        return ['category' => array_splice($store['categories'], $i, 1)[0]];
    });
}

function fill_known_iiko_ids(array $product, array $all): array
{
    $others = array_values(array_filter($all, fn($p) => $p['id'] !== $product['id']));
    // Своя категория — первой: у шаурмы и денера в iiko разные группы добавок и сами добавки.
    $cat = $product['categoryId'] ?? null;
    usort($others, fn($a, $b) => (int)(($a['categoryId'] ?? null) !== $cat) <=> (int)(($b['categoryId'] ?? null) !== $cat));
    if (isset($product['modifierGroups'])) {
        $product['modifierGroups'] = array_map(function ($g) use ($others, $product) {
            if (empty($g['iikoGroupId'])) {
                foreach ($others as $p) foreach ($p['modifierGroups'] ?? [] as $og) {
                    if (!empty($og['iikoGroupId']) && modifier_group_key($og) === modifier_group_key($g)) { $g['iikoGroupId'] = $og['iikoGroupId']; break 2; }
                }
            }
            $g['modifiers'] = array_map(function ($m) use ($others, $product) {
                if (!empty($m['iikoProductId'])) return $m;
                $id = find_known_modifier_iiko_id($others, $m['name'] ?? '', $product['categoryId'] ?? null);
                if ($id) $m['iikoProductId'] = $id;
                return $m;
            }, $g['modifiers']);
            return $g;
        }, $product['modifierGroups']);
    }
    if (isset($product['variantGroups'])) {
        $product['variantGroups'] = array_map(function ($g) use ($others) {
            $g['options'] = array_map(function ($o) use ($g, $others) {
                if (!empty($o['iikoSizeId'])) return $o;
                $id = find_known_variant_iiko_id($others, $g, $o);
                if ($id) $o['iikoSizeId'] = $id;
                return $o;
            }, $g['options']);
            return $g;
        }, $product['variantGroups']);
    }
    return $product;
}

function iiko_directory_get(): array { $s = menu_read(); return build_iiko_directory($s['products'], $s['categories']); }

function iiko_directory_update(array $patch): array
{
    return menu_mutate(function (&$store) use ($patch) {
        $store['products'] = apply_iiko_directory($store['products'], $patch);
        return build_iiko_directory($store['products'], $store['categories']);
    });
}

function product_update(string $id, array $patch): ?array
{
    return menu_mutate(function (&$store, &$write) use ($id, $patch) {
        $i = find_index($store['products'], $id);
        if ($i < 0) { $write = false; return null; }
        $next = fill_known_iiko_ids(apply_product_patch($store['products'][$i], $patch), $store['products']);
        $store['products'][$i] = $next;
        return $next;
    });
}

function product_delete(string $id): array
{
    return menu_mutate(function (&$store, &$write) use ($id) {
        $i = find_index($store['products'], $id);
        if ($i < 0) { $write = false; return ['error' => 'product_not_found']; }
        return ['product' => array_splice($store['products'], $i, 1)[0]];
    });
}

function product_create(array $in): array
{
    $catId = trim(js_str($in['categoryId'] ?? ''));
    if ($catId === '' || !menu_category($catId)) return ['error' => 'category_not_found'];
    return menu_mutate(function (&$store) use ($in, $catId) {
        $max = -1;
        foreach ($store['products'] as $p) if ($p['categoryId'] === $catId) $max = max($max, $p['sort'] ?? 0);
        $product = build_new_product([
            'id' => short_id('prod'),
            'categoryId' => $catId,
            'name' => $in['name'] ?? null,
            'description' => $in['description'] ?? null,
            'weightGrams' => $in['weightGrams'] ?? null,
            'pieceCount' => $in['pieceCount'] ?? null,
            'quantityUnit' => $in['quantityUnit'] ?? null,
            'price' => $in['price'] ?? $in['priceFrom'] ?? $in['basePrice'] ?? null,
            'iikoProductId' => $in['iikoProductId'] ?? null,
        ]);
        $product['sort'] = $max + 1;
        $product = fill_known_iiko_ids($product, $store['products']);
        $store['products'][] = $product;
        return ['product' => $product];
    });
}

function category_save_image(string $categoryId, string $tmp): ?array
{
    $file = "$categoryId.webp";
    $rel = "images/categories/$file?v=" . now_ms();
    save_webp($tmp, public_path("images/categories/$file"));
    $cat = category_update($categoryId, ['imageUrl' => $rel]);
    return $cat ? ['category' => $cat, 'imageUrl' => $rel] : null;
}

function product_save_image(string $productId, string $tmp): ?array
{
    $file = "$productId.webp";
    $rel = "images/products/$file?v=" . now_ms();
    save_webp($tmp, public_path("images/products/$file"));
    $p = product_update($productId, ['imageUrl' => $rel]);
    return $p ? ['product' => $p, 'imageUrl' => $rel] : null;
}

function products_reorder(string $categoryId, mixed $order): ?array
{
    if ($categoryId === '' || !is_list_array($order) || !$order) return null;
    $ok = menu_mutate(function (&$store, &$write) use ($categoryId, $order) {
        $catProducts = array_values(array_filter($store['products'], fn($p) => $p['categoryId'] === $categoryId));
        if (reorder_by_ids($catProducts, $order) === null) { $write = false; return false; }
        foreach ($order as $idx => $id) {
            $i = find_index($store['products'], $id);
            if ($i >= 0) $store['products'][$i]['sort'] = $idx;
        }
        return true;
    });
    return $ok ? menu_products($categoryId) : null;
}

// ---------- добавки ----------

function apply_modifier_quantity(array $base, array $in): array
{
    $pc = max(0, num0($in['pieceCount'] ?? null));
    $w = max(0, num0($in['weightGrams'] ?? null));
    $next = $base;
    if ($pc > 0) {
        $next['pieceCount'] = (int)round($pc);
        $next['quantityUnit'] = 'pcs';
        unset($next['weightGrams']);
    } elseif ($w > 0) {
        $next['weightGrams'] = $w;
        $next['quantityUnit'] = ($in['quantityUnit'] ?? null) === 'ml' ? 'ml' : 'g';
        unset($next['pieceCount']);
    } else {
        unset($next['weightGrams'], $next['pieceCount'], $next['quantityUnit']);
    }
    return $next;
}

function extras_group_index(array $groups): int
{
    foreach ($groups as $i => $g) if (($g['id'] ?? null) === EXTRAS_GROUP_ID) return $i;
    return -1;
}

function modifier_create(string $productId, array $in): ?array
{
    return menu_mutate(function (&$store, &$write) use ($productId, $in) {
        $i = find_index($store['products'], $productId);
        if ($i < 0) { $write = false; return null; }
        $product = $store['products'][$i];
        $groups = $product['modifierGroups'] ?? [];
        $gi = extras_group_index($groups);
        if ($gi < 0) {
            $groups[] = ['id' => EXTRAS_GROUP_ID, 'name' => 'Добавки', 'minPick' => 0, 'maxPick' => 20, 'modifiers' => []];
            $gi = count($groups) - 1;
        }
        $name = trim(js_str($in['name'] ?? ''));
        $mod = [
            'id' => short_id('mod'),
            'name' => $name !== '' ? $name : 'Новая добавка',
            'description' => ($in['description'] ?? null) !== null ? trim(js_str($in['description'])) : '',
            'price' => max(0, num0($in['price'] ?? null)),
            'imageUrl' => $in['imageUrl'] ?? PLACEHOLDER_PRODUCT_IMAGE,
        ];
        if ($iid = normalize_iiko_id($in['iikoProductId'] ?? null)) $mod['iikoProductId'] = $iid;
        $mod = apply_modifier_quantity($mod, $in);
        if (empty($mod['iikoProductId']) && ($known = find_known_modifier_iiko_id($store['products'], $mod['name'], $product['categoryId'] ?? null))) {
            $mod['iikoProductId'] = $known;
        }
        $groups[$gi]['modifiers'][] = $mod;
        $product['modifierGroups'] = $groups;
        $store['products'][$i] = $product;
        return ['product' => $product, 'modifier' => $mod];
    });
}

function modifier_update(string $productId, string $modId, array $p): ?array
{
    return menu_mutate(function (&$store, &$write) use ($productId, $modId, $p) {
        $i = find_index($store['products'], $productId);
        if ($i < 0) { $write = false; return null; }
        $product = $store['products'][$i];
        $groups = $product['modifierGroups'] ?? [];
        $gi = extras_group_index($groups);
        if ($gi < 0) { $write = false; return null; }
        $mi = find_index($groups[$gi]['modifiers'], $modId);
        if ($mi < 0) { $write = false; return null; }
        $cur = $groups[$gi]['modifiers'][$mi];
        $next = $cur;
        if (array_key_exists('name', $p)) { $n = trim(js_str($p['name'])); $next['name'] = $n !== '' ? $n : $cur['name']; }
        if (array_key_exists('description', $p)) $next['description'] = trim(js_str($p['description']));
        if (array_key_exists('price', $p)) $next['price'] = max(0, num0($p['price']));
        if (array_key_exists('imageUrl', $p)) $next['imageUrl'] = $p['imageUrl'];
        if (array_key_exists('hidden', $p)) $next['hidden'] = (bool)$p['hidden'];
        $next = set_iiko_id($next, 'iikoProductId', $p, 'iikoProductId');
        if (array_key_exists('weightGrams', $p) || array_key_exists('pieceCount', $p) || array_key_exists('quantityUnit', $p)) {
            $next = apply_modifier_quantity($next, [
                'weightGrams' => $p['weightGrams'] ?? $cur['weightGrams'] ?? null,
                'pieceCount' => $p['pieceCount'] ?? $cur['pieceCount'] ?? null,
                'quantityUnit' => $p['quantityUnit'] ?? $cur['quantityUnit'] ?? null,
            ]);
        }
        $groups[$gi]['modifiers'][$mi] = $next;
        $product['modifierGroups'] = $groups;
        $store['products'][$i] = $product;
        return ['product' => $product, 'modifier' => $next];
    });
}

function modifiers_reorder(string $productId, mixed $order): ?array
{
    return menu_mutate(function (&$store, &$write) use ($productId, $order) {
        $i = find_index($store['products'], $productId);
        $gi = $i >= 0 ? extras_group_index($store['products'][$i]['modifierGroups'] ?? []) : -1;
        $re = $gi >= 0 ? reorder_by_ids($store['products'][$i]['modifierGroups'][$gi]['modifiers'], $order) : null;
        if ($re === null) { $write = false; return null; }
        $store['products'][$i]['modifierGroups'][$gi]['modifiers'] = $re;
        return ['product' => $store['products'][$i]];
    });
}

function modifier_delete(string $productId, string $modId): ?array
{
    return menu_mutate(function (&$store, &$write) use ($productId, $modId) {
        $i = find_index($store['products'], $productId);
        if ($i < 0) { $write = false; return null; }
        $product = $store['products'][$i];
        $groups = $product['modifierGroups'] ?? [];
        $gi = extras_group_index($groups);
        if ($gi < 0) { $write = false; return null; }
        $mods = array_values(array_filter($groups[$gi]['modifiers'], fn($m) => $m['id'] !== $modId));
        if (count($mods) === count($groups[$gi]['modifiers'])) { $write = false; return null; }
        if (!$mods) $groups = array_values(array_filter($groups, fn($g) => ($g['id'] ?? null) !== EXTRAS_GROUP_ID));
        else $groups[$gi]['modifiers'] = $mods;
        if ($groups) $product['modifierGroups'] = $groups; else unset($product['modifierGroups']);
        $store['products'][$i] = $product;
        return ['product' => $product];
    });
}

function modifier_save_image(string $productId, string $modId, string $tmp): ?array
{
    $file = "$modId.webp";
    $rel = "images/modifiers/$file?v=" . now_ms();
    save_webp($tmp, public_path("images/modifiers/$file"));
    $r = modifier_update($productId, $modId, ['imageUrl' => $rel]);
    return $r ? ['product' => $r['product'], 'modifier' => $r['modifier'], 'imageUrl' => $rel] : null;
}

// ---------- убираемые ингредиенты ----------

function removable_create(string $productId, array $in): ?array
{
    return menu_mutate(function (&$store, &$write) use ($productId, $in) {
        $i = find_index($store['products'], $productId);
        if ($i < 0) { $write = false; return null; }
        $name = trim(js_str($in['name'] ?? ''));
        $item = ['id' => short_id('rem'), 'name' => $name !== '' ? $name : 'Ингредиент', 'imageUrl' => $in['imageUrl'] ?? PLACEHOLDER_PRODUCT_IMAGE];
        $store['products'][$i]['removableIngredients'][] = $item;
        return ['product' => $store['products'][$i], 'item' => $item];
    });
}

function removable_update(string $productId, string $itemId, array $p): ?array
{
    return menu_mutate(function (&$store, &$write) use ($productId, $itemId, $p) {
        $i = find_index($store['products'], $productId);
        $ri = $i >= 0 ? find_index($store['products'][$i]['removableIngredients'] ?? [], $itemId) : -1;
        if ($ri < 0) { $write = false; return null; }
        $cur = $store['products'][$i]['removableIngredients'][$ri];
        if (array_key_exists('name', $p)) { $n = trim(js_str($p['name'])); $cur['name'] = $n !== '' ? $n : $cur['name']; }
        if (array_key_exists('hidden', $p)) $cur['hidden'] = (bool)$p['hidden'];
        if (array_key_exists('imageUrl', $p)) $cur['imageUrl'] = $p['imageUrl'];
        $store['products'][$i]['removableIngredients'][$ri] = $cur;
        return ['product' => $store['products'][$i], 'item' => $cur];
    });
}

function removables_reorder(string $productId, mixed $order): ?array
{
    return menu_mutate(function (&$store, &$write) use ($productId, $order) {
        $i = find_index($store['products'], $productId);
        $re = $i >= 0 ? reorder_by_ids($store['products'][$i]['removableIngredients'] ?? [], $order) : null;
        if ($re === null) { $write = false; return null; }
        $store['products'][$i]['removableIngredients'] = $re;
        return ['product' => $store['products'][$i]];
    });
}

function removable_delete(string $productId, string $itemId): ?array
{
    return menu_mutate(function (&$store, &$write) use ($productId, $itemId) {
        $i = find_index($store['products'], $productId);
        if ($i < 0) { $write = false; return null; }
        $list = $store['products'][$i]['removableIngredients'] ?? [];
        $next = array_values(array_filter($list, fn($r) => $r['id'] !== $itemId));
        if (count($next) === count($list)) { $write = false; return null; }
        if ($next) $store['products'][$i]['removableIngredients'] = $next;
        else unset($store['products'][$i]['removableIngredients']);
        return ['product' => $store['products'][$i]];
    });
}

function removable_save_image(string $productId, string $itemId, string $tmp): ?array
{
    $file = "$itemId.webp";
    $rel = "images/removables/$file?v=" . now_ms();
    save_webp($tmp, public_path("images/removables/$file"));
    $r = removable_update($productId, $itemId, ['imageUrl' => $rel]);
    return $r ? ['product' => $r['product'], 'item' => $r['item'], 'imageUrl' => $rel] : null;
}
