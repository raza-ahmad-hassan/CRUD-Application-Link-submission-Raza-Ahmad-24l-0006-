<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/lib/helpers.php';
require_once dirname(__DIR__) . '/lib/db.php';
require_once dirname(__DIR__) . '/lib/auth.php';
require_once dirname(__DIR__) . '/lib/products.php';

$method = allowMethods(['GET', 'POST', 'PUT', 'DELETE']);

try {
    if ($method === 'GET') {
        if (($_GET['action'] ?? '') === 'image') {
            $id = productId($_GET['id'] ?? null);
            $image = db()->prepare(
                "SELECT image_mime, encode(image_data, 'base64') AS image_base64
                 FROM products WHERE id = :id"
            );
            $image->execute([':id' => $id]);
            $row = $image->fetch();
            if ($row === false) {
                respond(404, ['error' => 'Image not found.']);
            }

            $mime = in_array($row['image_mime'], ['image/jpeg', 'image/png', 'image/webp'], true)
                ? $row['image_mime']
                : 'application/octet-stream';
            $bytes = base64_decode(str_replace(["\r", "\n"], '', (string) $row['image_base64']), true);
            if ($bytes === false) {
                throw new RuntimeException('Stored product image is not valid base64.');
            }
            http_response_code(200);
            header('Content-Type: ' . $mime);
            header('Content-Length: ' . strlen($bytes));
            header('X-Content-Type-Options: nosniff');
            header('Cache-Control: public, max-age=300');
            echo $bytes;
            exit;
        }

        $status = trim((string) ($_GET['status'] ?? ''));
        if ($status !== '' && $status !== 'All' && !in_array($status, PRODUCT_STATUSES, true)) {
            respond(400, ['error' => 'Invalid status filter.']);
        }

        $pdo = db();
        $query = 'SELECT ' . productColumns() . ' FROM products';
        if ($status !== '' && $status !== 'All') {
            $statement = $pdo->prepare($query . ' WHERE status = :status ORDER BY id DESC');
            $statement->execute([':status' => $status]);
        } else {
            $statement = $pdo->query($query . ' ORDER BY id DESC');
        }
        $summary = $pdo->query(
            "SELECT COUNT(*) AS total_products,
                    COALESCE(SUM(quantity), 0) AS total_units,
                    COALESCE(SUM(unit_price * quantity), 0) AS total_value,
                    COUNT(*) FILTER (WHERE status = 'In Stock') AS in_stock_count,
                    COUNT(*) FILTER (WHERE status = 'Low Stock') AS low_stock_count,
                    COUNT(*) FILTER (WHERE status = 'Out of Stock') AS out_of_stock_count,
                    COUNT(*) FILTER (WHERE status = 'Discontinued') AS discontinued_count
             FROM products"
        )->fetch();

        respond(200, [
            'products' => array_map('formatProduct', $statement->fetchAll()),
            'summary' => [
                'totalProducts' => (int) $summary['total_products'],
                'totalUnits' => (int) $summary['total_units'],
                'totalInventoryValue' => (float) $summary['total_value'],
                'inStockCount' => (int) $summary['in_stock_count'],
                'lowStockCount' => (int) $summary['low_stock_count'],
                'outOfStockCount' => (int) $summary['out_of_stock_count'],
                'discontinuedCount' => (int) $summary['discontinued_count'],
            ],
        ]);
    }

    requireAdmin();
    $input = in_array($method, ['POST', 'PUT'], true) ? requestBody() : [];

    if ($method === 'POST') {
        $validated = validateProduct($input, true);
        if ($validated['errors'] !== []) {
            respond(422, ['error' => $validated['errors'][0], 'errors' => $validated['errors']]);
        }

        $product = $validated['data'];
        $statement = db()->prepare(
            'INSERT INTO products
                (sku, name, category, brand, unit_price, quantity, reorder_level,
                 supplier, warehouse_location, status, image_mime, image_data)
             VALUES
                (:sku, :name, :category, :brand, :unit_price, :quantity, :reorder_level,
                 :supplier, :warehouse_location, :status, :image_mime, decode(:image_data, \'base64\'))
             RETURNING ' . productColumns()
        );
        $statement->execute(productParameters($product) + [
            ':image_mime' => $product['image']['mime'],
            ':image_data' => base64_encode($product['image']['bytes']),
        ]);
        respond(201, ['data' => formatProduct($statement->fetch())]);
    }

    if ($method === 'PUT') {
        $id = productId($input['id'] ?? null);
        $validated = validateProduct($input, false);
        if ($validated['errors'] !== []) {
            respond(422, ['error' => $validated['errors'][0], 'errors' => $validated['errors']]);
        }

        $product = $validated['data'];
        $parameters = productParameters($product);
        $imageSql = '';
        if ($product['image'] !== null) {
            $imageSql = ', image_mime = :image_mime, image_data = decode(:image_data, \'base64\')';
            $parameters[':image_mime'] = $product['image']['mime'];
            $parameters[':image_data'] = base64_encode($product['image']['bytes']);
        }
        $parameters[':id'] = $id;
        $statement = db()->prepare(
            'UPDATE products SET
                sku = :sku, name = :name, category = :category, brand = :brand,
                unit_price = :unit_price, quantity = :quantity, reorder_level = :reorder_level,
                supplier = :supplier, warehouse_location = :warehouse_location,
                status = :status' . $imageSql . ', updated_at = NOW()
             WHERE id = :id
             RETURNING ' . productColumns()
        );
        $statement->execute($parameters);
        $row = $statement->fetch();
        if ($row === false) {
            respond(404, ['error' => 'Product not found.']);
        }
        respond(200, ['data' => formatProduct($row)]);
    }

    $id = productId($_GET['id'] ?? null);
    $statement = db()->prepare('DELETE FROM products WHERE id = :id RETURNING id');
    $statement->execute([':id' => $id]);
    $deletedId = $statement->fetchColumn();
    if ($deletedId === false) {
        respond(404, ['error' => 'Product not found.']);
    }
    respond(200, ['deleted' => true, 'id' => (int) $deletedId]);
} catch (PDOException $error) {
    if ($error->getCode() === '23505') {
        respond(409, ['error' => 'A product with this SKU already exists.']);
    }
    error_log('Products API error: ' . $error->getMessage());
    respond(500, ['error' => 'A database error occurred. Please try again.']);
} catch (RuntimeException $error) {
    error_log('Products API configuration error: ' . $error->getMessage());
    respond(500, ['error' => $error->getMessage()]);
}
