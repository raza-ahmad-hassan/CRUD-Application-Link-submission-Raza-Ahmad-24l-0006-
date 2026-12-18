<?php

declare(strict_types=1);

require_once __DIR__ . '/helpers.php';

function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $url = env('DATABASE_URL');
    if ($url === '') {
        throw new RuntimeException('DATABASE_URL is not configured.');
    }

    $parts = parse_url($url);
    if (!is_array($parts)) {
        throw new RuntimeException('DATABASE_URL is not a valid PostgreSQL connection URL.');
    }

    $scheme = strtolower($parts['scheme'] ?? '');
    $host = $parts['host'] ?? '';
    $database = rawurldecode(ltrim($parts['path'] ?? '', '/'));
    $username = rawurldecode($parts['user'] ?? '');
    $password = rawurldecode($parts['pass'] ?? '');
    if (
        !in_array($scheme, ['postgres', 'postgresql'], true)
        || $host === ''
        || $database === ''
        || $username === ''
        || strpbrk($host . $database, " ;'\r\n") !== false
    ) {
        throw new RuntimeException('DATABASE_URL is not a valid PostgreSQL connection URL.');
    }

    $query = [];
    parse_str($parts['query'] ?? '', $query);
    $sslMode = $query['sslmode'] ?? 'require';
    if (!in_array($sslMode, ['require', 'verify-ca', 'verify-full', 'prefer', 'allow', 'disable'], true)) {
        throw new RuntimeException('DATABASE_URL contains an unsupported sslmode.');
    }

    if (!in_array('pgsql', PDO::getAvailableDrivers(), true)) {
        throw new RuntimeException('The PHP pdo_pgsql extension is not enabled.');
    }

    $dsn = sprintf(
        'pgsql:host=%s;port=%d;dbname=%s;sslmode=%s;connect_timeout=10',
        $host,
        (int) ($parts['port'] ?? 5432),
        $database,
        $sslMode
    );

    try {
        $pdo = new PDO($dsn, $username, $password, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => true,
        ]);
    } catch (PDOException $error) {
        error_log('Neon connection failed: ' . $error->getMessage());
        throw new RuntimeException('Could not connect to the Neon database. Check DATABASE_URL.', 0, $error);
    }

    try {
        ensureSchema($pdo);
    } catch (PDOException $error) {
        error_log('Database schema setup failed: ' . $error->getMessage());
        throw new RuntimeException('Could not initialize the database schema. Check Neon database permissions.', 0, $error);
    }

    return $pdo;
}

function ensureSchema(PDO $pdo): void
{
    $pdo->exec(
        "CREATE TABLE IF NOT EXISTS products (
            id SERIAL PRIMARY KEY,
            sku VARCHAR(40) UNIQUE NOT NULL,
            name VARCHAR(150) NOT NULL,
            category VARCHAR(80) NOT NULL,
            brand VARCHAR(100) NOT NULL,
            unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),
            quantity INTEGER NOT NULL CHECK (quantity >= 0),
            reorder_level INTEGER NOT NULL CHECK (reorder_level >= 0),
            supplier VARCHAR(120) NOT NULL,
            warehouse_location VARCHAR(80) NOT NULL,
            status VARCHAR(30) NOT NULL CHECK (status IN ('In Stock', 'Low Stock', 'Out of Stock', 'Discontinued')),
            image_mime VARCHAR(30) NOT NULL CHECK (image_mime IN ('image/jpeg', 'image/png', 'image/webp')),
            image_data BYTEA NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )"
    );
    $pdo->exec('CREATE INDEX IF NOT EXISTS idx_products_status ON products (status)');
}
