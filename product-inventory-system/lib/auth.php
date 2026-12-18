<?php

declare(strict_types=1);

require_once __DIR__ . '/helpers.php';

const AUTH_COOKIE = 'pis_session';
const AUTH_LIFETIME = 28800;

function authConfig(): array
{
    $config = [
        'username' => env('ADMIN_USER'),
        'password' => env('ADMIN_PASS'),
        'secret' => env('APP_AUTH_SECRET'),
    ];
    if ($config['username'] === '' || $config['password'] === '' || strlen($config['secret']) < 32) {
        respond(500, ['error' => 'Admin login is not configured. Set ADMIN_USER, ADMIN_PASS, and a 32+ character APP_AUTH_SECRET.']);
    }

    return $config;
}

function base64UrlEncode(string $value): string
{
    return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
}

function authSign(string $value, string $secret): string
{
    return base64UrlEncode(hash_hmac('sha256', $value, $secret, true));
}

function authSetCookie(string $value, int $expires): void
{
    setcookie(AUTH_COOKIE, $value, [
        'expires' => $expires,
        'path' => '/',
        'secure' => env('COOKIE_SECURE') !== 'false',
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
}

function authLogin(string $username): array
{
    $config = authConfig();
    $payload = [
        'username' => $username,
        'csrf' => bin2hex(random_bytes(32)),
        'expires' => time() + AUTH_LIFETIME,
    ];
    $encoded = base64UrlEncode(json_encode($payload, JSON_THROW_ON_ERROR));
    authSetCookie($encoded . '.' . authSign($encoded, $config['secret']), $payload['expires']);

    return $payload;
}

function authLogout(): void
{
    authSetCookie('', time() - 3600);
}

function authSession(): ?array
{
    $config = authConfig();
    $token = $_COOKIE[AUTH_COOKIE] ?? '';
    if (!is_string($token) || substr_count($token, '.') !== 1) {
        return null;
    }

    [$encoded, $providedSignature] = explode('.', $token, 2);
    if ($encoded === '' || $providedSignature === '' || !hash_equals(authSign($encoded, $config['secret']), $providedSignature)) {
        return null;
    }

    $json = base64_decode(strtr($encoded, '-_', '+/'), true);
    $payload = $json === false ? null : json_decode($json, true);
    if (
        !is_array($payload)
        || !is_string($payload['username'] ?? null)
        || !hash_equals($config['username'], $payload['username'])
        || !is_string($payload['csrf'] ?? null)
        || !preg_match('/^[a-f0-9]{64}$/', $payload['csrf'])
        || !is_int($payload['expires'] ?? null)
        || $payload['expires'] <= time()
    ) {
        return null;
    }

    return $payload;
}

function validCsrfToken(array $session, mixed $token): bool
{
    return is_string($token)
        && isset($session['csrf'])
        && is_string($session['csrf'])
        && hash_equals($session['csrf'], $token);
}

function requireAdmin(bool $verifyCsrf = true): array
{
    $session = authSession();
    if ($session === null) {
        respond(401, ['error' => 'Please sign in as an administrator.']);
    }

    if ($verifyCsrf && !validCsrfToken($session, $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '')) {
        respond(403, ['error' => 'Your session token expired. Refresh the page and try again.']);
    }

    return $session;
}
