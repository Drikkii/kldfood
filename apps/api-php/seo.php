<?php
/**
 * SEO-страницы для SPA: берёт собранный index.html и для каждого адреса подставляет
 * title, description, canonical, robots, Open Graph, Schema JSON-LD и текст страницы
 * (h1, меню с ценами, адреса, вакансии) из живых данных. React при загрузке заменяет
 * текст в #root своим интерфейсом — посетитель разницы не видит, поисковик видит контент.
 * Несуществующие адреса → 404. Подключается из ~/www/<домен>/seo-page.php.
 */

declare(strict_types=1);

ini_set('display_errors', '0');
ini_set('log_errors', '1');

require __DIR__ . '/lib/core.php';
require __DIR__ . '/lib/stores.php';
require __DIR__ . '/lib/menu.php';
require __DIR__ . '/lib/catalog.php';

foreach ([getenv('KLDFOOD_ENV') ?: '', dirname(__DIR__) . '/kldfood-api/.env', dirname(__DIR__) . '/api/.env'] as $envFile) {
    if ($envFile !== '' && is_file($envFile)) { env_load($envFile); break; }
}

const SITE_NAME = 'FIRE FOOD';
const SITE_URL = 'https://firefood39.ru';

function h(string $s): string { return htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }

/** «10:00–23:00» → «Mo-Su 10:00-23:00» (schema.org openingHours). */
function opening_hours(string $s): ?string
{
    return preg_match('/(\d{1,2}:\d\d)\s*[–-]\s*(\d{1,2}:\d\d)/u', $s, $m) ? "Mo-Su {$m[1]}-{$m[2]}" : null;
}

function price_text(array $p): string
{
    // Есть размеры — перечисляем их: «Мини 360 г — 390 ₽, …», «5 шт — 120 ₽, 11 шт — 250 ₽».
    foreach ($p['variantGroups'] ?? [] as $g) {
        if (($g['kind'] ?? $g['id'] ?? '') !== 'size' || count($g['options'] ?? []) < 2) continue;
        $parts = [];
        foreach ($g['options'] as $o) {
            $qty = isset($o['pieceCount']) ? '' : (isset($o['weightGrams']) ? ' ' . $o['weightGrams'] . (($o['quantityUnit'] ?? '') === 'ml' ? ' мл' : ' г') : '');
            $parts[] = $o['name'] . $qty . ' — ' . $o['price'] . ' ₽';
        }
        return implode(', ', $parts);
    }
    $price = $p['priceFrom'] ?? $p['basePrice'] ?? null;
    if ($price === null) return '';
    $hasSizes = false;
    foreach ($p['variantGroups'] ?? [] as $g) if (count($g['options'] ?? []) > 1) $hasSizes = true;
    return ($hasSizes ? 'от ' : '') . $price . ' ₽';
}

function schema_graph(array $extra = []): array
{
    $locs = locations();
    $menu = menu_catalog();
    $sections = [];
    foreach ($menu['categories'] as $c) {
        $items = [];
        foreach ($menu['products'] as $p) {
            if ($p['categoryId'] !== $c['id'] || !empty($p['hidden'])) continue;
            $item = ['@type' => 'MenuItem', 'name' => $p['name']];
            if (($p['description'] ?? '') !== '') $item['description'] = $p['description'];
            $price = $p['priceFrom'] ?? $p['basePrice'] ?? null;
            if ($price !== null) $item['offers'] = ['@type' => 'Offer', 'price' => $price, 'priceCurrency' => 'RUB'];
            $items[] = $item;
        }
        if ($items) $sections[] = ['@type' => 'MenuSection', 'name' => $c['name'], 'hasMenuItem' => $items];
    }
    $graph = [
        ['@type' => 'WebSite', '@id' => SITE_URL . '/#website', 'url' => SITE_URL . '/', 'name' => SITE_NAME, 'inLanguage' => 'ru'],
        ['@type' => 'Organization', '@id' => SITE_URL . '/#org', 'name' => SITE_NAME, 'url' => SITE_URL . '/',
            'logo' => SITE_URL . '/images/logodevil.png'],
        ['@type' => 'Menu', '@id' => SITE_URL . '/#menu', 'name' => 'Меню ' . SITE_NAME, 'inLanguage' => 'ru', 'hasMenuSection' => $sections],
    ];
    foreach ($locs as $l) {
        $r = [
            '@type' => 'FastFoodRestaurant',
            '@id' => SITE_URL . '/#' . $l['id'],
            'name' => $l['name'],
            'parentOrganization' => ['@id' => SITE_URL . '/#org'],
            'url' => SITE_URL . '/location',
            'image' => SITE_URL . '/images/logodevil.png',
            'servesCuisine' => ['Шаурма', 'Донер', 'Фастфуд'],
            'priceRange' => '₽',
            'hasMenu' => ['@id' => SITE_URL . '/#menu'],
            'address' => ['@type' => 'PostalAddress', 'streetAddress' => $l['address'], 'addressLocality' => $l['city'], 'addressCountry' => 'RU'],
        ];
        if ($oh = opening_hours($l['workHours'] ?? '')) $r['openingHours'] = $oh;
        if (!empty($l['phone'])) $r['telephone'] = $l['phone'];
        $graph[] = $r;
    }
    return ['@context' => 'https://schema.org', '@graph' => array_merge($graph, $extra)];
}

function breadcrumbs(string $name, string $path): array
{
    return ['@type' => 'BreadcrumbList', 'itemListElement' => [
        ['@type' => 'ListItem', 'position' => 1, 'name' => 'Главная', 'item' => SITE_URL . '/'],
        ['@type' => 'ListItem', 'position' => 2, 'name' => $name, 'item' => SITE_URL . $path],
    ]];
}

/** Меню текстом; $onlyCategory — только одна категория (страницы /shaurma, /doner…). */
function menu_html(?string $onlyCategory = null): string
{
    $menu = menu_catalog();
    $out = '';
    foreach ($menu['categories'] as $c) {
        if ($onlyCategory !== null && $c['id'] !== $onlyCategory) continue;
        $items = [];
        foreach ($menu['products'] as $p) {
            if ($p['categoryId'] !== $c['id'] || !empty($p['hidden'])) continue;
            $t = price_text($p);
            $d = trim((string)($p['description'] ?? ''));
            $items[] = '<li><b>' . h($p['name']) . '</b>' . ($t !== '' ? ' — ' . h($t) : '') . ($d !== '' ? '. ' . h($d) : '') . '</li>';
        }
        if ($items) $out .= '<h2>' . h($c['name']) . '</h2><ul>' . implode('', $items) . '</ul>';
    }
    return $out;
}

function locations_html(): string
{
    $li = [];
    foreach (locations() as $l) {
        $ways = array_filter([$l['pickup'] ? 'самовывоз' : '', $l['delivery'] ? 'доставка' : '']);
        $li[] = '<li><b>' . h($l['name']) . '</b> — ' . h($l['city'] . ', ' . $l['address']) . ', ' . h($l['workHours']) . ' (' . h(implode(', ', $ways)) . ')</li>';
    }
    return '<ul>' . implode('', $li) . '</ul>';
}

/** Описание страницы: [title, description, h1, html, robots, schemaExtra] или null = 404. */
function page_for(string $path): ?array
{
    $index = 'index, follow';
    $noindex = 'noindex, follow';
    switch ($path) {
        case '/':
            return ['FIRE FOOD — шаурма и донеры с доставкой в Калининграде',
                'Шаурма, донеры и лаваш-доги в Калининграде: доставка и самовывоз из трёх точек. Меню с ценами и онлайн-заказ на сайте.',
                'Шаурма и донеры в Калининграде — FIRE FOOD',
                '<p>Готовим на открытом огне. Доставка и самовывоз, работаем каждый день.</p>'
                . '<details><summary>Меню и цены</summary>' . menu_html() . '</details>'
                . '<h2>Наши точки</h2>' . locations_html(), $index, []];
        case '/about':
            return ['О FIRE FOOD — шаурма на открытом огне в Калининграде',
                'FIRE FOOD — три точки в Калининграде: шаурма и донеры на открытом огне, свежие овощи и соусы каждый день, самовывоз за 5–7 минут.',
                'О компании FIRE FOOD',
                '<p>Мясо жарится на открытом огне. Овощи и лаваш привозим с утра, соусы готовим на месте. Самовывоз — 5–7 минут, доставка по городу — в среднем 40 минут.</p>'
                . locations_html(), $index, [breadcrumbs('О компании', '/about')]];
        case '/promotions':
            $slides = array_filter(slides_list(), fn($s) => trim((string)$s['title']) !== '');
            $li = array_map(fn($s) => '<li>' . h(trim($s['title'] . '. ' . ($s['subtitle'] ?? ''), ' .')) . '</li>', $slides);
            return ['Акции FIRE FOOD — скидки на шаурму в Калининграде',
                'Актуальные акции и спецпредложения FIRE FOOD в Калининграде: скидки на шаурму, донеры и комбо при заказе на сайте и в точках.',
                'Акции FIRE FOOD', '<ul>' . implode('', $li) . '</ul>', $index, [breadcrumbs('Акции', '/promotions')]];
        case '/career':
            $li = array_map(fn($v) => '<li><b>' . h($v['title']) . '</b>' . (!empty($v['salaryFrom']) ? ' — от ' . h(number_format((float)$v['salaryFrom'], 0, '', ' ')) . ' ₽' : '')
                . ', ' . h($v['schedule'] ?? '') . '</li>', vacancies_public());
            return ['Вакансии FIRE FOOD в Калининграде — работа в фастфуде',
                'Работа в FIRE FOOD в Калининграде: повара, кассиры, помощники. Официальное оформление, график 2/2 и 5/2, обучение с нуля.',
                'Работа у нас', '<ul>' . implode('', $li) . '</ul>', $index, [breadcrumbs('Вакансии', '/career')]];
        case '/location':
            return ['Адреса FIRE FOOD в Калининграде — точки самовывоза',
                'Три точки FIRE FOOD в Калининграде: адреса, часы работы, самовывоз и доставка. Выберите ближайшую и оформите заказ онлайн.',
                'Наши точки в Калининграде', locations_html(), $index, [breadcrumbs('Адреса', '/location')]];
        // Страницы под поисковые запросы: человек видит главную, промотанную к этой же категории
        // (React: HomePage2 focusCategoryId) — содержимое для робота и человека совпадает.
        case '/shaurma':
            return ['Шаурма в Калининграде — FIRE FOOD, доставка и самовывоз',
                'Шаурма в Калининграде: курица, говядина, микс, острая Fire hit, сырная, с фаршем и веган. Три размера, доставка и самовывоз.',
                'Шаурма в Калининграде',
                '<p>Шаурма Classic и острая Fire hit с халапеньо — с курицей, говядиной или микс, сырная, с фаршем из мраморной говядины и веганская. Размеры мини, стандарт и мега, добавки на выбор.</p>'
                . menu_html('cat-shawarma') . '<h2>Где забрать</h2>' . locations_html(), $index, [breadcrumbs('Шаурма', '/shaurma')]];
        case '/doner':
            return ['Донер в Калининграде — FIRE FOOD, цены и доставка',
                'Донер (денер) в Калининграде: в булке с курицей, говядиной или микс, и денер на тарелке с картошкой фри. Цены, доставка и самовывоз.',
                'Донер в Калининграде',
                '<p>Денер в булке — с курицей, говядиной или микс, размеры стандарт и мега. И денер на тарелке: мясо, картошка фри, овощи, хлеб и соусы.</p>'
                . menu_html('cat-doner') . '<h2>Где забрать</h2>' . locations_html(), $index, [breadcrumbs('Донер', '/doner')]];
        case '/lavash-dog':
            return ['Лаваш-доги в Калининграде — FIRE FOOD',
                'Лаваш-доги и хот-доги в Калининграде: сосиска в лаваше или булке, с овощами и соусами, с одной или двумя сосисками. Заказ онлайн.',
                'Лаваш-доги в Калининграде',
                '<p>Сосиска в лаваше и классический хот-дог в булке — с одной или двумя сосисками, с соусами и овощами.</p>'
                . menu_html('cat-lavash-dogs') . '<h2>Где забрать</h2>' . locations_html(), $index, [breadcrumbs('Лаваш-доги', '/lavash-dog')]];
        case '/dostavka-shaurmy':
            return ['Доставка шаурмы в Калининграде — FIRE FOOD',
                'Доставка шаурмы по Калининграду в среднем за 40 минут, самовывоз — за 5–7 минут. Работаем каждый день, заказ онлайн на сайте.',
                'Доставка шаурмы в Калининграде',
                '<p>Доставляем шаурму, донеры и лаваш-доги по Калининграду — в среднем за 40 минут. Самовывоз — 5–7 минут. Заказ — на сайте.</p>'
                . menu_html('cat-shawarma') . '<h2>Откуда доставляем</h2>' . locations_html(), $index, [breadcrumbs('Доставка шаурмы', '/dostavka-shaurmy')]];
        case '/privacy':
            return ['Политика конфиденциальности — FIRE FOOD',
                'Политика обработки персональных данных FIRE FOOD: какие данные собираем при заказе на сайте, зачем и как их защищаем.',
                'Политика конфиденциальности', '', $index, []];
        case '/checkout':
        case '/cart':
        case '/franchise':
            return ['FIRE FOOD — Калининград', 'FIRE FOOD — шаурма и донеры в Калининграде.', '', '', $noindex, []];
    }
    if (preg_match('#^/order/[^/]+$#', $path) || preg_match('#^/(admin|classic)(/.*)?$#', $path)) {
        return ['FIRE FOOD — Калининград', 'FIRE FOOD — шаурма и донеры в Калининграде.', '', '', 'noindex, nofollow', []];
    }
    if (preg_match('#^/promo/([^/]+)$#', $path, $m)) {
        $s = slide_get($m[1]);
        if ($s && !empty($s['hasPage'])) {
            $t = mb_substr(trim($s['title']) . ' — акция FIRE FOOD', 0, 60);
            $d = trim(($s['subtitle'] ?? '') . ' ' . strip_tags((string)($s['pageContent'] ?? '')));
            $d = mb_substr($d !== '' ? $d : 'Акция FIRE FOOD в Калининграде.', 0, 160);
            return [$t, $d, trim($s['title']), '<p>' . h($d) . '</p>', $index, [breadcrumbs('Акции', '/promotions')]];
        }
    }
    return null;
}

// ---------- сборка ответа ----------

$path = '/' . trim(rawurldecode(parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/'), '/');
$path = $path === '/' ? '/' : rtrim($path, '/');
$page = page_for($path);
$status = $page ? 200 : 404;
$page ??= ['Страница не найдена — FIRE FOOD', 'Такой страницы нет. Перейдите на главную FIRE FOOD — шаурма и донеры в Калининграде.', 'Страница не найдена', '', 'noindex, follow', []];
[$title, $desc, $h1, $html, $robots, $schemaExtra] = $page;

// До запуска сайт закрыт от индексации целиком. Открыть: SEO_INDEXABLE=1 в ~/kldfood-api/.env.
$pageRobots = $robots; // Schema выводим по «настоящей» метке страницы — чтобы её можно было проверить до запуска
if (env('SEO_INDEXABLE') !== '1') {
    $robots = 'noindex, nofollow';
    header('X-Robots-Tag: noindex, nofollow');
}

$template = (string)@file_get_contents(public_path('index.html'));
if ($template === '') { http_response_code(503); exit('index.html not found'); }

$canonical = SITE_URL . ($path === '/' ? '/' : $path);
$img = SITE_URL . '/images/logodevil.png';
$head = '<title>' . h($title) . '</title>' . "\n"
    . '    <meta name="description" content="' . h($desc) . '" />' . "\n"
    . '    <meta name="robots" content="' . h($robots) . '" />' . "\n"
    . ($status === 200 ? '    <link rel="canonical" href="' . h($canonical) . '" />' . "\n" : '')
    . '    <meta property="og:type" content="website" />' . "\n"
    . '    <meta property="og:site_name" content="' . SITE_NAME . '" />' . "\n"
    . '    <meta property="og:locale" content="ru_RU" />' . "\n"
    . '    <meta property="og:title" content="' . h($title) . '" />' . "\n"
    . '    <meta property="og:description" content="' . h($desc) . '" />' . "\n"
    . '    <meta property="og:url" content="' . h($canonical) . '" />' . "\n"
    . '    <meta property="og:image" content="' . h($img) . '" />' . "\n"
    . '    <meta name="twitter:card" content="summary_large_image" />';
if ($status === 200 && str_starts_with($pageRobots, 'index')) {
    $head .= "\n" . '    <script type="application/ld+json">'
        . json_encode(schema_graph($schemaExtra), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG)
        . '</script>';
}

// Главная: предзагрузка картинки ТЕКУЩЕГО первого слайда (порядок из админки) + сами слайды в HTML,
// чтобы React сразу рисовал настоящий слайдер, не дожидаясь /api/hero-slides. Поменяли слайды
// в админке — здесь подхватится автоматически. Телефон качает только мобильную картинку, ПК — десктопную.
// Брейкпоинт 900px — как в <picture> (HeroSlider2.tsx) и index.css.
if ($path === '/' && $status === 200) {
    $slides = [];
    try { $slides = slides_list(); } catch (Throwable $e) { $slides = []; }
    $first = $slides[0] ?? null;
    if ($first) {
        $assetUrl = static function ($u): string {
            $u = trim((string)$u);
            if ($u === '') return '';
            return preg_match('#^(https?:)?//#', $u) ? $u : '/' . ltrim($u, '/');
        };
        $desk = $assetUrl($first['imageDesktopUrl'] ?? ($first['imageUrl'] ?? ''));
        $mob = $assetUrl($first['imageMobileUrl'] ?? '');
        $pre = static fn(string $href, string $media) => "\n" . '    <link rel="preload" as="image" fetchpriority="high" href="'
            . h($href) . '"' . ($media !== '' ? ' media="' . $media . '"' : '') . ' />';
        if ($mob !== '' && $desk !== '') {
            $head .= $pre($mob, '(max-width: 900px)') . $pre($desk, '(min-width: 901px)');
        } elseif ($mob !== '' || $desk !== '') {
            $head .= $pre($mob !== '' ? $mob : $desk, '');
        }
    }
    if ($slides) {
        $head .= "\n" . '    <script>window.__FF_HERO_SLIDES__='
            . json_encode(array_values($slides), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP)
            . ';</script>';
    }
}

// Страницы с меню (главная + посадочные): меню целиком в HTML (window.__FF_MENU__) — первый рендер
// сразу с данными админки, без ожидания /api/menu. На главной — preload фото первых карточек
// (на мобилке это самый крупный элемент первого экрана = LCP). Меняется меню в админке — меняется и тут.
if ($status === 200 && in_array($path, ['/', '/shaurma', '/doner', '/lavash-dog', '/dostavka-shaurmy'], true)) {
    try {
        $c = catalog_for_location(null);
        $pub = ['categories' => $c['categories'], 'products' => array_map('to_public_product', $c['products'])];
        $head .= "\n" . '    <script>window.__FF_MENU__='
            . json_encode($pub, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP)
            . ';</script>';
        if ($path === '/') {
            foreach ($pub['categories'] as $cat) {
                $list = array_values(array_filter($pub['products'], fn($p) => ($p['categoryId'] ?? '') === $cat['id']));
                if (!$list) continue;
                usort($list, function ($a, $b) {
                    $sa = $a['sort'] ?? PHP_INT_MAX; $sb = $b['sort'] ?? PHP_INT_MAX;
                    return $sa <=> $sb ?: strcmp((string)$a['id'], (string)$b['id']);
                });
                $seen = [];
                foreach (array_slice($list, 0, 2) as $i => $p) {
                    $u = trim((string)($p['imageUrl'] ?? ''));
                    if ($u === '' || isset($seen[$u])) continue;
                    $seen[$u] = true;
                    if (!preg_match('#^(https?:)?//#', $u)) $u = '/' . ltrim($u, '/');
                    $head .= "\n" . '    <link rel="preload" as="image"' . ($i === 0 ? ' fetchpriority="high"' : '')
                        . ' href="' . h($u) . '" />';
                }
                break;
            }
        }
    } catch (Throwable $e) { /* без вшитого меню сайт работает как раньше */ }
}

$body = $h1 !== '' ? '<div class="seo-static"><h1>' . h($h1) . '</h1>' . $html . '</div>' : '';

$out = preg_replace('#<title>.*?</title>#s', str_replace(['\\', '$'], ['\\\\', '\$'], $head), $template, 1);
$out = str_replace('<div id="root"></div>', '<div id="root">' . $body . '</div>', (string)$out);

http_response_code($status);
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-cache');
echo $out;
