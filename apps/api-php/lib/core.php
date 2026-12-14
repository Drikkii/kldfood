<?php
/**
 * Ядро PHP-API kldfood: настройки (.env), пути, JSON-ответы, тело запроса,
 * безопасная запись JSON-хранилищ (flock + атомарный rename), лимиты запросов.
 * Порт apps/api/src/config.js, paths.js, middleware/rate-limit.js.
 */

declare(strict_types=1);

final class HttpError extends Exception
{
    public function __construct(public int $status, public string $errorCode, public array $extra = [])
    {
        parent::__construct($errorCode);
    }
}

// ---------- настройки ----------

function env_load(string $file): void
{
    if (!is_file($file)) return;
    foreach (file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
        $line = trim($line);
        if ($line === '' || $line[0] === '#' || !str_contains($line, '=')) continue;
        [$k, $v] = explode('=', $line, 2);
        $k = trim($k);
        $v = trim($v);
        if (strlen($v) >= 2 && ($v[0] === '"' || $v[0] === "'") && $v[-1] === $v[0]) $v = substr($v, 1, -1);
        if (getenv($k) === false) putenv("$k=$v");
        $_ENV[$k] = $_ENV[$k] ?? $v;
    }
}

function env(string $key, string $default = ''): string
{
    $v = $_ENV[$key] ?? getenv($key);
    return ($v === false || $v === null) ? $default : (string)$v;
}

function cfg(): array
{
    static $c = null;
    if ($c !== null) return $c;
    $webOrigin = env('WEB_ORIGIN', 'http://localhost:5173');
    $c = [
        'nodeEnv' => env('NODE_ENV', 'development'),
        'webOrigin' => $webOrigin,
        'dataDir' => rtrim(env('API_DATA_DIR', dirname(__DIR__, 2) . '/api/data'), '/'),
        'webPublicDir' => rtrim(env('WEB_PUBLIC_DIR', dirname(__DIR__, 2) . '/web/public'), '/'),
        'jwtSecret' => trim(env('ADMIN_JWT_SECRET')),
        'cookieSecure' => str_starts_with(trim($webOrigin), 'https://'),
        'yookassa' => [
            'shopId' => env('YOOKASSA_SHOP_ID'),
            'secretKey' => env('YOOKASSA_SECRET_KEY'),
            'returnUrl' => env('YOOKASSA_RETURN_URL'),
        ],
        'iiko' => [
            'apiUrl' => rtrim(env('IIKO_API_URL', 'https://api-ru.iiko.services'), '/'),
            'appId' => env('IIKO_APP_ID'),
            'clientSecret' => env('IIKO_CLIENT_SECRET'),
            'apiKey' => env('IIKO_API_KEY'),
            // Классический api-логин (iikoWeb → Cloud Api → Интеграции) — если нет appId/clientSecret/apiKey.
            'apiLogin' => env('IIKO_API_LOGIN'),
            'webhookAuthToken' => env('IIKO_WEBHOOK_AUTH_TOKEN'),
            'onlinePaymentTypeId' => env('IIKO_ONLINE_PAYMENT_TYPE_ID'),
            'fiscalizedExternally' => env('IIKO_FISCALIZED_EXTERNALLY') === 'true',
        ],
    ];
    if ($c['jwtSecret'] === '') {
        // Как в Node: без секрета в .env — случайный (сессии живут до конца запроса, т.е. вход не сохранится).
        $c['jwtSecret'] = bin2hex(random_bytes(32));
    }
    return $c;
}

function data_path(string $name): string { return cfg()['dataDir'] . '/' . $name; }
function public_path(string $rel): string { return cfg()['webPublicDir'] . '/' . $rel; }

// ---------- утилиты (поведение как в JS) ----------

function now_iso(): string
{
    $t = microtime(true);
    return gmdate('Y-m-d\TH:i:s', (int)$t) . sprintf('.%03dZ', (int)(($t - floor($t)) * 1000));
}

function now_ms(): int { return (int)floor(microtime(true) * 1000); }

function uuid4(): string
{
    $b = random_bytes(16);
    $b[6] = chr((ord($b[6]) & 0x0f) | 0x40);
    $b[8] = chr((ord($b[8]) & 0x3f) | 0x80);
    $h = bin2hex($b);
    return substr($h, 0, 8) . '-' . substr($h, 8, 4) . '-' . substr($h, 12, 4) . '-' . substr($h, 16, 4) . '-' . substr($h, 20);
}

function short_id(string $prefix): string { return $prefix . '-' . substr(uuid4(), 0, 8); }

/** JS Number(x): число или NaN (null). */
function js_number(mixed $v): int|float|null
{
    if (is_int($v) || is_float($v)) return is_float($v) && is_nan($v) ? null : $v;
    if (is_bool($v)) return $v ? 1 : 0;
    if ($v === null) return 0;
    if (is_string($v)) {
        $s = trim($v);
        if ($s === '') return 0;
        if (is_numeric($s)) return $s + 0;
        return null;
    }
    return null;
}

/** JS: Number(x) || 0 */
function num0(mixed $v): int|float
{
    $n = js_number($v);
    return ($n === null || $n == 0) ? 0 : $n;
}

/** Число без лишнего «.0» (199.0 → 199). */
function clean_num(int|float $n): int|float
{
    return (is_float($n) && floor($n) == $n && abs($n) < PHP_INT_MAX) ? (int)$n : $n;
}

function js_str(mixed $v): string
{
    if ($v === null) return '';
    if (is_bool($v)) return $v ? 'true' : 'false';
    if (is_array($v)) return '';
    return (string)$v;
}

function is_list_array(mixed $v): bool { return is_array($v) && array_is_list($v); }

function is_assoc_array(mixed $v): bool { return is_array($v) && ($v === [] || !array_is_list($v)); }

// ---------- JSON-хранилища ----------

function json_encode_pretty(mixed $data): string
{
    $json = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    // PHP отступает 4 пробелами, Node — 2: держим формат файлов как был.
    return preg_replace_callback('/^( +)/m', fn($m) => str_repeat(' ', intdiv(strlen($m[1]), 2)), $json) . "\n";
}

function store_read(string $path, mixed $default = null): mixed
{
    if (!is_file($path)) {
        if ($default !== null) return $default;
        throw new RuntimeException("store not found: " . basename($path));
    }
    return json_decode((string)file_get_contents($path), true, 512, JSON_THROW_ON_ERROR);
}

function store_write(string $path, mixed $data): void
{
    $dir = dirname($path);
    if (!is_dir($dir)) mkdir($dir, 0755, true);
    $tmp = $path . '.tmp-' . getmypid() . '-' . bin2hex(random_bytes(3));
    file_put_contents($tmp, json_encode_pretty($data));
    rename($tmp, $path);
}

/**
 * Чтение-изменение-запись под замком. $fn получает данные по ссылке и возвращает результат.
 * Если $fn вернул ['__nowrite' => true, ...] — файл не пишется.
 */
function store_mutate(string $path, callable $fn, mixed $default = null): mixed
{
    $dir = dirname($path);
    if (!is_dir($dir)) mkdir($dir, 0755, true);
    $lock = fopen($path . '.lock', 'c');
    flock($lock, LOCK_EX);
    try {
        $data = store_read($path, $default);
        $write = true;
        $result = $fn($data, $write);
        if ($write) store_write($path, $data);
        return $result;
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}

// ---------- запрос / ответ ----------

function request_method(): string { return strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET'); }

function request_body(): array
{
    static $body = null;
    if ($body !== null) return $body;
    $type = strtolower($_SERVER['CONTENT_TYPE'] ?? '');
    if (str_contains($type, 'application/json')) {
        $raw = (string)file_get_contents('php://input');
        if (strlen($raw) > 1024 * 1024) throw new HttpError(413, 'payload_too_large');
        if (trim($raw) === '') return $body = [];
        try {
            $parsed = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            throw new HttpError(400, 'invalid_json');
        }
        return $body = is_array($parsed) ? $parsed : [];
    }
    if (str_contains($type, 'multipart/form-data') || str_contains($type, 'application/x-www-form-urlencoded')) {
        return $body = $_POST;
    }
    return $body = [];
}

/** Тело как JSON-значение (iiko шлёт массив событий). */
function request_json_raw(): mixed
{
    $raw = (string)file_get_contents('php://input');
    return $raw === '' ? null : json_decode($raw, true);
}

function request_header(string $name): string
{
    $key = 'HTTP_' . strtoupper(str_replace('-', '_', $name));
    return (string)($_SERVER[$key] ?? $_SERVER['REDIRECT_' . $key] ?? '');
}

function client_ip(): string { return (string)($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0'); }

function send_json(int $status, mixed $data): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    $json = (string)json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    // gzip для больших ответов (меню ~47 КБ → ~8 КБ): на reg.ru JSON от PHP сервер сам не сжимает.
    header('Vary: Accept-Encoding', false);
    if (strlen($json) > 1024 && str_contains($_SERVER['HTTP_ACCEPT_ENCODING'] ?? '', 'gzip')
        && function_exists('gzencode') && !headers_sent()) {
        $gz = gzencode($json, 6);
        if ($gz !== false) {
            header('Content-Encoding: gzip');
            header('Content-Length: ' . strlen($gz));
            echo $gz;
            exit;
        }
    }
    echo $json;
    exit;
}

function send_status(int $status): never
{
    $text = [200 => 'OK', 401 => 'Unauthorized', 404 => 'Not Found'][$status] ?? 'OK';
    http_response_code($status);
    header('Content-Type: text/plain; charset=utf-8');
    echo $text;
    exit;
}

function apply_cors(): void
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin === '') return;
    $c = cfg();
    $allowed = $c['nodeEnv'] === 'production'
        ? $origin === $c['webOrigin']
        : true; // dev: как в Node — пускаем всех
    if (!$allowed) return;
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Access-Control-Allow-Credentials: true');
    header('Vary: Origin');
    if (request_method() === 'OPTIONS') {
        header('Access-Control-Allow-Methods: GET,HEAD,PUT,PATCH,POST,DELETE');
        $reqHeaders = $_SERVER['HTTP_ACCESS_CONTROL_REQUEST_HEADERS'] ?? '';
        if ($reqHeaders !== '') header('Access-Control-Allow-Headers: ' . $reqHeaders);
        http_response_code(204);
        exit;
    }
}

// ---------- лимиты запросов (вместо express-rate-limit, в файлах) ----------

function rate_limit(string $bucket, int $windowSec, int $limit, string $error): void
{
    $file = data_path('_ratelimit/' . $bucket . '-' . sha1(client_ip()) . '.json');
    $now = time();
    $blocked = store_mutate($file, function (&$hits, &$write) use ($now, $windowSec, $limit) {
        $hits = array_values(array_filter(is_array($hits) ? $hits : [], fn($t) => $t > $now - $windowSec));
        if (count($hits) >= $limit) {
            $write = false;
            return true;
        }
        $hits[] = $now;
        return false;
    }, []);
    if ($blocked) {
        header('Retry-After: ' . $windowSec);
        send_json(429, ['error' => $error]);
    }
}
