<?php
/**
 * Хранилища: админы, отзывы, вакансии, слайды, политика конфиденциальности, картинки (webp).
 * Порт apps/api/src/services/{admin-users,reviews,vacancies,hero-slides,privacy-policy}-store.js,
 * hero-image-upload.js, webp-upload.js.
 */

declare(strict_types=1);

const ADMIN_PERMISSIONS = ['slider', 'menu', 'reviews', 'career', 'privacy'];

/** Порядок id → переупорядоченный список или null (общая логика reorder*). */
function reorder_by_ids(array $items, mixed $orderedIds): ?array
{
    if (!is_list_array($orderedIds) || count($orderedIds) === 0) return null;
    $byId = [];
    foreach ($items as $it) $byId[$it['id']] = $it;
    if (count($orderedIds) !== count($byId)) return null;
    $seen = [];
    $out = [];
    foreach ($orderedIds as $id) {
        if (!is_string($id) || isset($seen[$id]) || !isset($byId[$id])) return null;
        $seen[$id] = true;
        $out[] = $byId[$id];
    }
    return $out;
}

function sort_by_sort(array $items): array
{
    usort($items, fn($a, $b) => ($a['sort'] ?? 0) <=> ($b['sort'] ?? 0));
    return $items;
}

function find_index(array $list, string $id): int
{
    foreach ($list as $i => $it) if (($it['id'] ?? null) === $id) return $i;
    return -1;
}

// ================= админы =================

function admin_store_path(): string { return data_path('admin-users.json'); }
function admin_read(): array { return store_read(admin_store_path(), ['users' => []]); }

function admin_sanitize(array $u): array { unset($u['passwordHash']); return $u; }

function admin_list(): array { return array_map('admin_sanitize', admin_read()['users']); }

function admin_find_by_id(string $id): ?array
{
    foreach (admin_read()['users'] as $u) if ($u['id'] === $id) return $u;
    return null;
}

function admin_verify_password(string $username, string $password): ?array
{
    foreach (admin_read()['users'] as $u) {
        if ($u['username'] === $username) {
            return password_verify($password, $u['passwordHash']) ? admin_sanitize($u) : null;
        }
    }
    // Нет такого логина — всё равно тратим время на bcrypt, чтобы по скорости ответа
    // нельзя было узнать, какие логины существуют (2026-12-14).
    password_verify($password, '$2y$10$or4CUft0uRTAoK5JSBErWeHutmOSSdC.99djz8lTZaQkAWYfKfh.a'); // готовый bcrypt-хэш (cost 10) слова timing-equalizer
    return null;
}

function admin_hash(string $password): string { return password_hash($password, PASSWORD_BCRYPT, ['cost' => 10]); }

function admin_create(array $in): array
{
    return store_mutate(admin_store_path(), function (&$store) use ($in) {
        $username = trim(js_str($in['username'] ?? ''));
        $password = js_str($in['password'] ?? '');
        if ($username === '') throw new HttpError(400, 'username_required');
        if ($password === '' || mb_strlen($password) < 8) throw new HttpError(400, 'weak_password');
        foreach ($store['users'] as $u) if ($u['username'] === $username) throw new HttpError(400, 'username_taken');
        $perms = is_list_array($in['permissions'] ?? null)
            ? array_values(array_filter($in['permissions'], fn($p) => in_array($p, ADMIN_PERMISSIONS, true)))
            : [];
        $user = [
            'id' => short_id('admin'),
            'username' => $username,
            'passwordHash' => admin_hash($password),
            'role' => 'admin',
            'permissions' => $perms,
            'createdAt' => now_iso(),
            'passwordChangedAt' => now_iso(),
        ];
        $store['users'][] = $user;
        return admin_sanitize($user);
    }, ['users' => []]);
}

function admin_change_password(string $id, mixed $current, mixed $new): void
{
    store_mutate(admin_store_path(), function (&$store) use ($id, $current, $new) {
        $i = find_index($store['users'], $id);
        if ($i < 0) throw new HttpError(400, 'user_not_found');
        if (!password_verify(js_str($current), $store['users'][$i]['passwordHash'])) throw new HttpError(400, 'wrong_current_password');
        if (!$new || mb_strlen(js_str($new)) < 8) throw new HttpError(400, 'weak_password');
        $store['users'][$i]['passwordHash'] = admin_hash(js_str($new));
        $store['users'][$i]['passwordChangedAt'] = now_iso();
    });
}

function admin_set_password(string $id, mixed $new): void
{
    store_mutate(admin_store_path(), function (&$store) use ($id, $new) {
        $i = find_index($store['users'], $id);
        if ($i < 0) throw new HttpError(404, 'user_not_found');
        if (!$new || mb_strlen(js_str($new)) < 8) throw new HttpError(400, 'weak_password');
        $store['users'][$i]['passwordHash'] = admin_hash(js_str($new));
        $store['users'][$i]['passwordChangedAt'] = now_iso();
    });
}

function admin_set_permissions(string $id, mixed $permissions): array
{
    return store_mutate(admin_store_path(), function (&$store) use ($id, $permissions) {
        $i = find_index($store['users'], $id);
        if ($i < 0) throw new HttpError(404, 'user_not_found');
        if ($store['users'][$i]['role'] === 'master') throw new HttpError(400, 'cannot_edit_master');
        $store['users'][$i]['permissions'] = is_array($permissions)
            ? array_values(array_filter(ADMIN_PERMISSIONS, fn($p) => in_array($p, $permissions, true)))
            : [];
        return admin_sanitize($store['users'][$i]);
    });
}

function admin_delete(string $id): ?array
{
    return store_mutate(admin_store_path(), function (&$store, &$write) use ($id) {
        $i = find_index($store['users'], $id);
        if ($i < 0) { $write = false; return null; }
        if ($store['users'][$i]['role'] === 'master') throw new HttpError(400, 'cannot_delete_master');
        $removed = array_splice($store['users'], $i, 1)[0];
        return admin_sanitize($removed);
    });
}

// ================= отзывы =================

function reviews_path(): string { return data_path('reviews.json'); }

function reviews_sorted(array $reviews): array
{
    // Как в Node: при одинаковой дате более поздние в файле идут первыми.
    $reviews = array_reverse($reviews);
    usort($reviews, fn($a, $b) => strcmp((string)$b['createdAt'], (string)$a['createdAt']));
    return $reviews;
}

function reviews_published(): array
{
    return reviews_sorted(array_values(array_filter(store_read(reviews_path())['reviews'], fn($r) => ($r['status'] ?? '') === 'published')));
}

function reviews_all(): array { return reviews_sorted(store_read(reviews_path())['reviews']); }

function review_create(string $author, string $text): array
{
    return store_mutate(reviews_path(), function (&$store) use ($author, $text) {
        $review = [
            'id' => short_id('review'),
            'author' => mb_substr(trim($author), 0, 60),
            'text' => mb_substr(trim($text), 0, 800),
            'rating' => 5,
            'status' => 'pending',
            'createdAt' => now_iso(),
        ];
        $store['reviews'][] = $review;
        return $review;
    });
}

function review_publish(string $id): ?array
{
    return store_mutate(reviews_path(), function (&$store, &$write) use ($id) {
        $i = find_index($store['reviews'], $id);
        if ($i < 0) { $write = false; return null; }
        $store['reviews'][$i]['status'] = 'published';
        return $store['reviews'][$i];
    });
}

function review_delete(string $id): ?array
{
    return store_mutate(reviews_path(), function (&$store, &$write) use ($id) {
        $i = find_index($store['reviews'], $id);
        if ($i < 0) { $write = false; return null; }
        return array_splice($store['reviews'], $i, 1)[0];
    });
}

// ================= вакансии =================

function vacancies_path(): string { return data_path('vacancies.json'); }

function str_list(mixed $v): array
{
    return is_list_array($v) ? array_map(fn($x) => trim(js_str($x)), $v) : [];
}

function vacancies_list(): array { return sort_by_sort(store_read(vacancies_path())['vacancies']); }

function vacancies_public(): array
{
    return array_map(function ($v) {
        $v['requirements'] = array_values(array_filter(array_map(fn($x) => trim(js_str($x)), $v['requirements'] ?? []), fn($x) => $x !== ''));
        $v['conditions'] = array_values(array_filter(array_map(fn($x) => trim(js_str($x)), $v['conditions'] ?? []), fn($x) => $x !== ''));
        return $v;
    }, vacancies_list());
}

function vacancy_get(string $id): ?array
{
    foreach (vacancies_list() as $v) if ($v['id'] === $id) return $v;
    return null;
}

function vacancy_create(array $in): array
{
    return store_mutate(vacancies_path(), function (&$store) use ($in) {
        $maxSort = -1;
        foreach ($store['vacancies'] as $v) $maxSort = max($maxSort, $v['sort'] ?? 0);
        $title = trim(js_str($in['title'] ?? 'Новая вакансия'));
        $vacancy = [
            'id' => short_id('vacancy'),
            'title' => $title !== '' ? $title : 'Новая вакансия',
            'salaryFrom' => max(0, num0($in['salaryFrom'] ?? null)),
            'experience' => trim(js_str($in['experience'] ?? 'от 1 года')),
            'employment' => trim(js_str($in['employment'] ?? 'Полный день')),
            'schedule' => trim(js_str($in['schedule'] ?? '5/2')),
            'requirements' => str_list($in['requirements'] ?? null),
            'conditions' => str_list($in['conditions'] ?? null),
            'sort' => $maxSort + 1,
        ];
        $store['vacancies'][] = $vacancy;
        return $vacancy;
    });
}

function vacancy_update(string $id, array $p): ?array
{
    return store_mutate(vacancies_path(), function (&$store, &$write) use ($id, $p) {
        $i = find_index($store['vacancies'], $id);
        if ($i < 0) { $write = false; return null; }
        $cur = $store['vacancies'][$i];
        if (array_key_exists('title', $p)) { $t = trim(js_str($p['title'])); $cur['title'] = $t !== '' ? $t : $cur['title']; }
        if (array_key_exists('salaryFrom', $p)) $cur['salaryFrom'] = max(0, num0($p['salaryFrom']));
        foreach (['experience', 'employment', 'schedule'] as $k) if (array_key_exists($k, $p)) $cur[$k] = trim(js_str($p[$k]));
        if (array_key_exists('requirements', $p)) $cur['requirements'] = str_list($p['requirements']);
        if (array_key_exists('conditions', $p)) $cur['conditions'] = str_list($p['conditions']);
        if (array_key_exists('sort', $p)) $cur['sort'] = js_number($p['sort']);
        $store['vacancies'][$i] = $cur;
        return $cur;
    });
}

function vacancy_delete(string $id): ?array
{
    return store_mutate(vacancies_path(), function (&$store, &$write) use ($id) {
        $i = find_index($store['vacancies'], $id);
        if ($i < 0) { $write = false; return null; }
        return array_splice($store['vacancies'], $i, 1)[0];
    });
}

function vacancies_reorder(mixed $order): ?array
{
    $ok = store_mutate(vacancies_path(), function (&$store, &$write) use ($order) {
        $re = reorder_by_ids($store['vacancies'], $order);
        if ($re === null) { $write = false; return false; }
        foreach ($re as $i => &$v) $v['sort'] = $i;
        $store['vacancies'] = $re;
        return true;
    });
    return $ok ? vacancies_list() : null;
}

// ================= слайды =================

function slides_path(): string { return data_path('hero-slides.json'); }

function slides_list(): array { return sort_by_sort(store_read(slides_path())['slides']); }

function slide_get(string $id): ?array
{
    foreach (slides_list() as $s) if ($s['id'] === $id) return $s;
    return null;
}

/** JS: input.x?.trim() || def (только для строк). */
function trim_or(mixed $v, string $def): string
{
    $s = is_string($v) ? trim($v) : '';
    return $s !== '' ? $s : $def;
}

function slide_create(array $in): array
{
    return store_mutate(slides_path(), function (&$store) use ($in) {
        $maxSort = -1;
        foreach ($store['slides'] as $s) $maxSort = max($maxSort, $s['sort'] ?? 0);
        $slide = [
            'id' => short_id('slide'),
            'title' => trim_or($in['title'] ?? null, 'Новый слайд'),
            'subtitle' => trim_or($in['subtitle'] ?? null, ''),
            'imageDesktopUrl' => null,
            'imageMobileUrl' => null,
            'accent' => trim_or($in['accent'] ?? null, '#ffcc00'),
            'link' => trim_or($in['link'] ?? null, ''),
            'hasPage' => (bool)($in['hasPage'] ?? false),
            'pageContent' => trim_or($in['pageContent'] ?? null, ''),
            'sort' => $maxSort + 1,
        ];
        $store['slides'][] = $slide;
        return $slide;
    });
}

function slide_update(string $id, array $p): ?array
{
    return store_mutate(slides_path(), function (&$store, &$write) use ($id, $p) {
        $i = find_index($store['slides'], $id);
        if ($i < 0) { $write = false; return null; }
        $cur = $store['slides'][$i];
        foreach (['title', 'subtitle', 'link'] as $k) if (array_key_exists($k, $p)) $cur[$k] = trim(js_str($p[$k]));
        if (array_key_exists('accent', $p)) { $a = trim(js_str($p['accent'])); $cur['accent'] = $a !== '' ? $a : $cur['accent']; }
        if (array_key_exists('hasPage', $p)) $cur['hasPage'] = (bool)$p['hasPage'];
        if (array_key_exists('pageContent', $p)) $cur['pageContent'] = js_str($p['pageContent']);
        if (array_key_exists('sort', $p)) $cur['sort'] = js_number($p['sort']);
        if (array_key_exists('imageDesktopUrl', $p)) $cur['imageDesktopUrl'] = $p['imageDesktopUrl'];
        if (array_key_exists('imageMobileUrl', $p)) $cur['imageMobileUrl'] = $p['imageMobileUrl'];
        $store['slides'][$i] = $cur;
        return $cur;
    });
}

function slide_delete(string $id): ?array
{
    return store_mutate(slides_path(), function (&$store, &$write) use ($id) {
        $i = find_index($store['slides'], $id);
        if ($i < 0) { $write = false; return null; }
        return array_splice($store['slides'], $i, 1)[0];
    });
}

function slides_reorder(mixed $order): ?array
{
    $ok = store_mutate(slides_path(), function (&$store, &$write) use ($order) {
        $re = reorder_by_ids($store['slides'], $order);
        if ($re === null) { $write = false; return false; }
        foreach ($re as $i => &$s) $s['sort'] = $i;
        $store['slides'] = $re;
        return true;
    });
    return $ok ? slides_list() : null;
}

function slide_save_image(string $slideId, string $variant, string $tmpFile): ?array
{
    $fileName = "$slideId-$variant.webp";
    $abs = public_path("images/hero/$fileName");
    $rel = "images/hero/$fileName?v=" . now_ms();
    save_webp($tmpFile, $abs);
    $slide = slide_update($slideId, $variant === 'desktop' ? ['imageDesktopUrl' => $rel] : ['imageMobileUrl' => $rel]);
    if (!$slide) { @unlink($abs); return null; }
    return ['slide' => $slide, 'imageUrl' => $rel];
}

function slide_delete_images(string $slideId): void
{
    foreach (['desktop', 'mobile'] as $v) @unlink(public_path("images/hero/$slideId-$v.webp"));
}

// ================= политика конфиденциальности =================

function privacy_path(): string { return data_path('privacy-policy.json'); }
function privacy_get(): array { return store_read(privacy_path()); }

function clean_text(mixed $v): string
{
    return mb_substr(trim(preg_replace('/\s+/u', ' ', js_str($v)) ?? ''), 0, 20000);
}

function sanitize_blocks(mixed $blocks): array
{
    if (!is_list_array($blocks)) return [];
    $out = [];
    foreach ($blocks as $b) {
        $type = is_array($b) ? ($b['type'] ?? null) : null;
        if ($type === 'h2' || $type === 'p') {
            $t = clean_text($b['text'] ?? '');
            if ($t !== '') $out[] = ['type' => $type, 'text' => $t];
        } elseif ($type === 'list') {
            $items = array_values(array_filter(array_map('clean_text', is_list_array($b['items'] ?? null) ? $b['items'] : []), fn($x) => $x !== ''));
            if ($items) $out[] = ['type' => 'list', 'items' => $items];
        }
    }
    return $out;
}

function privacy_update_text(array $in): array
{
    $docs = [];
    foreach (is_list_array($in['documents'] ?? null) ? $in['documents'] : [] as $doc) {
        $doc = is_array($doc) ? $doc : [];
        $d = [
            'title' => clean_text($doc['title'] ?? ''),
            'subtitle' => array_values(array_filter(array_map('clean_text', is_list_array($doc['subtitle'] ?? null) ? $doc['subtitle'] : []), fn($x) => $x !== '')),
            'blocks' => sanitize_blocks($doc['blocks'] ?? null),
        ];
        if ($d['title'] !== '' || $d['blocks']) $docs[] = $d;
    }
    if (!$docs) return ['ok' => false, 'error' => 'policy_empty'];
    $policy = store_mutate(privacy_path(), function (&$store) use ($in, $docs) {
        if (array_key_exists('edition', $in)) $store['edition'] = clean_text($in['edition']);
        $store['documents'] = $docs;
        $store['updatedAt'] = now_iso();
        return $store;
    });
    return ['ok' => true, 'policy' => $policy];
}

function privacy_save_pdf(string $tmpFile, string $originalName): array
{
    $head = (string)file_get_contents($tmpFile, false, null, 0, 5);
    if ($head !== '%PDF-') return ['ok' => false, 'error' => 'invalid_pdf'];
    $docsDir = public_path('docs');
    if (!is_dir($docsDir)) mkdir($docsDir, 0755, true);
    $fileName = 'privacy-policy-' . now_ms() . '.pdf';
    copy($tmpFile, "$docsDir/$fileName");
    $policy = store_mutate(privacy_path(), function (&$store) use ($fileName, $originalName, $docsDir) {
        $prev = basename(js_str($store['pdfUrl'] ?? ''));
        if (preg_match('/^privacy-policy-\d+\.pdf$/', $prev) && $prev !== $fileName && is_file("$docsDir/$prev")) {
            @unlink("$docsDir/$prev");
        }
        $clean = clean_text($originalName);
        $download = str_ends_with(mb_strtolower($clean), '.pdf') ? $clean : ($store['pdfFileName'] ?? '');
        $store['pdfUrl'] = "docs/$fileName";
        $store['pdfFileName'] = $download !== '' ? $download : 'privacy-policy.pdf';
        $store['updatedAt'] = now_iso();
        return $store;
    });
    return ['ok' => true, 'policy' => $policy];
}

// ================= картинки =================

/** Загруженный файл формы (поле "file"): путь к временному файлу или ошибка. */
function uploaded_file(string $kind, int $maxBytes): string
{
    $f = $_FILES['file'] ?? null;
    if (!$f || ($f['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) throw new HttpError(400, 'file_required');
    if ($f['error'] === UPLOAD_ERR_INI_SIZE || $f['error'] === UPLOAD_ERR_FORM_SIZE || $f['size'] > $maxBytes) {
        throw new HttpError(400, $kind === 'pdf' ? 'pdf_too_large' : 'file_too_large');
    }
    if ($f['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($f['tmp_name'])) throw new HttpError(400, 'file_required');
    $type = (string)($f['type'] ?? '');
    if ($kind === 'image' && !str_starts_with($type, 'image/')) throw new HttpError(400, 'invalid_image_type');
    if ($kind === 'pdf' && $type !== 'application/pdf' && !str_ends_with(mb_strtolower((string)$f['name']), '.pdf')) {
        throw new HttpError(400, 'invalid_pdf');
    }
    return $f['tmp_name'];
}

/** Любое фото → WebP (качество 85), с поворотом по EXIF — как sharp().rotate().webp(). */
function save_webp(string $srcFile, string $destAbs, int $quality = 85): void
{
    $bytes = (string)file_get_contents($srcFile);
    $img = @imagecreatefromstring($bytes);
    if (!$img) throw new HttpError(400, 'invalid_image_type');
    if (function_exists('exif_read_data') && str_starts_with($bytes, "\xFF\xD8")) {
        $exif = @exif_read_data($srcFile);
        $o = (int)($exif['Orientation'] ?? 1);
        if (in_array($o, [2, 4, 5, 7], true)) imageflip($img, IMG_FLIP_HORIZONTAL);
        $angle = match ($o) { 3, 4 => 180, 5, 6 => -90, 7, 8 => 90, default => 0 };
        if ($angle !== 0) { $r = imagerotate($img, $angle, 0); if ($r) { imagedestroy($img); $img = $r; } }
    }
    if (!imageistruecolor($img)) imagepalettetotruecolor($img);
    imagealphablending($img, false);
    imagesavealpha($img, true);
    $dir = dirname($destAbs);
    if (!is_dir($dir)) mkdir($dir, 0755, true);
    $tmp = $destAbs . '.tmp-' . getmypid();
    if (!imagewebp($img, $tmp, $quality)) throw new RuntimeException('webp_encode_failed');
    imagedestroy($img);
    rename($tmp, $destAbs);
}
