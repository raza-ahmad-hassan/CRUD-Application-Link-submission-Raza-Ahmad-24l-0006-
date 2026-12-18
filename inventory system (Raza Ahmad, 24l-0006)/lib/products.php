<?php

declare(strict_types=1);

require_once __DIR__ . '/helpers.php';

const PRODUCT_CATEGORIES = [
    'Electronics',
    'Peripherals',
    'Networking',
    'Storage',
    'Furniture',
    'Office Supplies',
];
const PRODUCT_STATUSES = ['In Stock', 'Low Stock', 'Out of Stock', 'Discontinued'];
const MAX_IMAGE_BYTES = 512000;

function productColumns(): string
{
    return 'id, sku, name, category, brand, unit_price, quantity, reorder_level, '
        . 'supplier, warehouse_location, status, image_mime, created_at, updated_at';
}

function productId(mixed $value): int
{
    $id = filter_var($value, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    if ($id === false) {
        respond(422, ['error' => 'A valid product ID is required.']);
    }

    return $id;
}

function formatProduct(array $row): array
{
    return [
        'id' => (int) $row['id'],
        'sku' => $row['sku'],
        'name' => $row['name'],
        'category' => $row['category'],
        'brand' => $row['brand'],
        'unit_price' => (float) $row['unit_price'],
        'quantity' => (int) $row['quantity'],
        'reorder_level' => (int) $row['reorder_level'],
        'supplier' => $row['supplier'],
        'warehouse_location' => $row['warehouse_location'],
        'status' => $row['status'],
        'image_mime' => $row['image_mime'],
        'image_url' => '/api/products.php?action=image&id=' . (int) $row['id']
            . '&v=' . rawurlencode(
                (new DateTimeImmutable((string) $row['updated_at']))->format('Uu')
            ),
        'created_at' => $row['created_at'],
        'updated_at' => $row['updated_at'],
    ];
}

function validateProductImage(mixed $value): array
{
    if (
        !is_string($value)
        || !preg_match('/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+\/=]+)$/', trim($value), $match)
    ) {
        return ['error' => 'Image must be a valid JPG, PNG, or WebP file.'];
    }

    $bytes = base64_decode($match[2], true);
    if ($bytes === false || $bytes === '') {
        return ['error' => 'Uploaded image is empty or invalid.'];
    }
    if (strlen($bytes) > MAX_IMAGE_BYTES) {
        return ['error' => 'Image exceeds the 500 KB limit.'];
    }

    $info = getimagesizefromstring($bytes);
    $mime = is_array($info) ? ($info['mime'] ?? '') : '';
    if (!in_array($mime, ['image/jpeg', 'image/png', 'image/webp'], true) || $mime !== $match[1]) {
        return ['error' => 'Image file signature does not match the declared format.'];
    }

    return ['mime' => $mime, 'bytes' => $bytes];
}

function validateProduct(array $input, bool $requireImage): array
{
    $errors = [];
    $string = static fn (mixed $value): string => is_string($value) ? trim($value) : '';
    $validText = static function (string $value, int $min, int $max): bool {
        return mb_strlen($value) >= $min
            && mb_strlen($value) <= $max
            && !preg_match('/[\x00-\x1F\x7F]/', $value);
    };

    $sku = $string($input['sku'] ?? null);
    if (!preg_match('/^[A-Za-z0-9_-]{2,40}$/', $sku)) {
        $errors[] = 'SKU must be 2-40 characters using letters, numbers, hyphens, or underscores.';
    }

    $name = $string($input['name'] ?? null);
    if (!$validText($name, 2, 150)) {
        $errors[] = 'Product Name must be 2-150 valid characters.';
    }

    $category = $string($input['category'] ?? null);
    if (!in_array($category, PRODUCT_CATEGORIES, true)) {
        $errors[] = 'Category must be one of the allowed categories.';
    }

    $brand = $string($input['brand'] ?? null);
    if (!$validText($brand, 1, 100)) {
        $errors[] = 'Brand must be 1-100 valid characters.';
    }

    $priceRaw = $input['unit_price'] ?? null;
    if (!is_numeric($priceRaw) || (float) $priceRaw < 0 || (float) $priceRaw > 9999999.99) {
        $errors[] = 'Unit Price must be between 0 and 9,999,999.99.';
    }

    $quantityRaw = $input['quantity'] ?? null;
    if (!is_scalar($quantityRaw) || !preg_match('/^\d+$/', (string) $quantityRaw) || (int) $quantityRaw > 1000000) {
        $errors[] = 'Quantity must be a whole number between 0 and 1,000,000.';
    }

    $reorderRaw = $input['reorder_level'] ?? null;
    if (!is_scalar($reorderRaw) || !preg_match('/^\d+$/', (string) $reorderRaw) || (int) $reorderRaw > 1000000) {
        $errors[] = 'Reorder Level must be a whole number between 0 and 1,000,000.';
    }

    $supplier = $string($input['supplier'] ?? null);
    if (!$validText($supplier, 2, 120)) {
        $errors[] = 'Supplier must be 2-120 valid characters.';
    }

    $location = $string($input['warehouse_location'] ?? null);
    if (!$validText($location, 2, 80)) {
        $errors[] = 'Warehouse Location must be 2-80 valid characters.';
    }

    $status = $string($input['status'] ?? null);
    if (!in_array($status, PRODUCT_STATUSES, true)) {
        $errors[] = 'Status must be In Stock, Low Stock, Out of Stock, or Discontinued.';
    }

    $image = null;
    if (isset($input['imageData']) && $input['imageData'] !== '') {
        $image = validateProductImage($input['imageData']);
        if (isset($image['error'])) {
            $errors[] = $image['error'];
        }
    } elseif ($requireImage) {
        $errors[] = 'Product image (JPG, PNG, or WebP under 500 KB) is required.';
    }

    if ($errors !== []) {
        return ['errors' => $errors, 'data' => null];
    }

    return [
        'errors' => [],
        'data' => [
            'sku' => $sku,
            'name' => $name,
            'category' => $category,
            'brand' => $brand,
            'unit_price' => round((float) $priceRaw, 2),
            'quantity' => (int) $quantityRaw,
            'reorder_level' => (int) $reorderRaw,
            'supplier' => $supplier,
            'warehouse_location' => $location,
            'status' => $status,
            'image' => $image,
        ],
    ];
}

function productParameters(array $product): array
{
    return [
        ':sku' => $product['sku'],
        ':name' => $product['name'],
        ':category' => $product['category'],
        ':brand' => $product['brand'],
        ':unit_price' => $product['unit_price'],
        ':quantity' => $product['quantity'],
        ':reorder_level' => $product['reorder_level'],
        ':supplier' => $product['supplier'],
        ':warehouse_location' => $product['warehouse_location'],
        ':status' => $product['status'],
    ];
}

