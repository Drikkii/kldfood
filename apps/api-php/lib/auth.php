<?php
/**
 * Админ-сессии: JWT HS256 в httpOnly-cookie admin_session (как jsonwebtoken в Node).
 * Порт apps/api/src/middleware/admin-auth.js.
 */

declare(strict_types=1);

const ADMIN_COOKIE = 'admin_session';
const ADMIN_TOKEN_TTL = 12 * 60 * 60;

function b64url_encode(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }
function b64url_decode(string $s): string|false { return base64_decode(strtr($s, '-_', '+/') . str_repeat('=', (4 - strlen($s) % 4) % 4), true); }

function jwt_sign(array $payload, string $secret): string
{
    $head = b64url_encode(json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
    $body = b64url_encode(json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE));
    $sig = b64url_encode(hash_hmac('sha256', "$head.$body", $secret, true));
    return "$head.$body.$sig";
}

function jwt_verify(string $token, string $secret): ?array
{
    $parts = explode('.', $token);
    if (count($parts) !== 3) return null;
    [$head, $body, $sig] = $parts;
    $header = json_decode((string)b64url_decode($head), true);
    if (($header['alg'] ?? '') !== 'HS256') return null;
    $expected = b64url_encode(hash_hmac('sha256', "$head.$body", $secret, true));
    if (!hash_equals($expected, $sig)) return null;
    $payload = json_decode((string)b64url_decode($body), true);
    if (!is_array($payload)) return null;
    if (isset($payload['exp']) && time() >= (int)$payload['exp']) return null;
    return $payload;
}

// ---------- защита входа от подбора (2026-12-14) ----------
// По IP: rate_limit('login') в index.php (10 попыток / 15 мин). По учётке: 8 неудачных / 15 мин —
// учётка временно закрыта для входа с ЛЮБОГО IP (подбор с разных адресов). Успешный вход сбрасывает счётчик.
const LOGIN_FAIL_WINDOW = 900;
const LOGIN_FAIL_LIMIT = 8;

function login_fail_path(string $username): string
{
    return data_path('_ratelimit/login-user-' . sha1(mb_strtolower(trim($username))) . '.json');
}

function login_guard_check(string $username): void
{
    $f = login_fail_path($username);
    $hits = is_file($f) ? (json_decode((string)file_get_contents($f), true) ?: []) : [];
    $recent = array_filter($hits, fn($t) => $t > time() - LOGIN_FAIL_WINDOW);
    if (count($recent) >= LOGIN_FAIL_LIMIT) {
        error_log('[kldfood-auth] login locked for account (too many failures), ip ' . client_ip());
        header('Retry-After: ' . LOGIN_FAIL_WINDOW);
        send_json(429, ['error' => 'too_many_attempts']);
    }
}

function login_guard_fail(string $username): void
{
    store_mutate(login_fail_path($username), function (&$hits) {
        $hits = array_values(array_filter(is_array($hits) ? $hits : [], fn($t) => $t > time() - LOGIN_FAIL_WINDOW));
        $hits[] = time();
    }, []);
    error_log('[kldfood-auth] failed login, ip ' . client_ip());
    usleep(random_int(300000, 700000)); // замедляем перебор
}

function login_guard_reset(string $username): void
{
    $f = login_fail_path($username);
    if (is_file($f)) store_write($f, []);
}

/** CSRF (2026-12-14): изменения в админке — только со своего сайта (кроме SameSite=Lax у cookie). */
function require_same_origin(): void
{
    if (cfg()['nodeEnv'] !== 'production') return;
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $site = $_SERVER['HTTP_SEC_FETCH_SITE'] ?? '';
    if ($site === 'cross-site' || ($origin !== '' && $origin !== cfg()['webOrigin'])) {
        send_json(403, ['error' => 'bad_origin']);
    }
}

function issue_session_cookie(array $user): void
{
    $now = time();
    $token = jwt_sign([
        'sub' => $user['id'],
        'pwc' => $user['passwordChangedAt'] ?? null,
        'iat' => $now,
        'exp' => $now + ADMIN_TOKEN_TTL,
    ], cfg()['jwtSecret']);
    setcookie(ADMIN_COOKIE, $token, [
        'expires' => $now + ADMIN_TOKEN_TTL,
        'path' => '/',
        'secure' => cfg()['cookieSecure'],
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function clear_session_cookie(): void
{
    setcookie(ADMIN_COOKIE, '', ['expires' => 1, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax']);
}

/**
 * Сессия хранит только id и отметку смены пароля; роль и права — всегда из актуальной записи.
 */
function read_session(): ?array
{
    $token = $_COOKIE[ADMIN_COOKIE] ?? '';
    if ($token === '') return null;
    $payload = jwt_verify($token, cfg()['jwtSecret']);
    if (!$payload) return null;
    $user = admin_find_by_id((string)($payload['sub'] ?? ''));
    if (!$user) return null;
    if (($user['passwordChangedAt'] ?? null) !== ($payload['pwc'] ?? null)) return null;
    return [
        'id' => $user['id'],
        'username' => $user['username'],
        'role' => $user['role'],
        'permissions' => $user['permissions'] ?? [],
    ];
}

function require_auth(): array
{
    $s = read_session();
    if (!$s) send_json(401, ['error' => 'unauthorized']);
    return $s;
}

function require_master(): array
{
    $s = require_auth();
    if ($s['role'] !== 'master') send_json(403, ['error' => 'forbidden']);
    return $s;
}

function require_permission(string $scope): array
{
    $s = require_auth();
    if ($s['role'] === 'master' || in_array($scope, $s['permissions'], true)) return $s;
    send_json(403, ['error' => 'forbidden']);
}
