const { query } = require('../../lib/db');
const { requireAuth } = require('../../lib/auth');
const { validateProductInput } = require('../../lib/validate');
const { sendJson, readJsonBody, extractIdFromReq } = require('../../lib/http');

function formatProductRow(row) {
  const version = row.updated_at ? new Date(row.updated_at).getTime() : Date.now();
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    category: row.category,
    brand: row.brand,
    unit_price: Number(row.unit_price),
    quantity: Number(row.quantity),
    reorder_level: Number(row.reorder_level),
    supplier: row.supplier,
    warehouse_location: row.warehouse_location,
    status: row.status,
    image_mime: row.image_mime,
    image_url: `/api/products/${row.id}/image?v=${version}`,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

module.exports = async function handler(req, res) {
  const user = requireAuth(req, res);
  if (!user) return;

  const id = extractIdFromReq(req);
  if (!id) {
    return sendJson(res, 400, { error: 'Invalid product ID.' });
  }

  if (req.method === 'GET') {
    try {
      const result = await query(
        `SELECT id, sku, name, category, brand, unit_price, quantity,
                reorder_level, supplier, warehouse_location, status,
                image_mime, created_at, updated_at
         FROM products
         WHERE id = $1`,
        [id]
      );
      if (result.rows.length === 0) {
        return sendJson(res, 404, { error: 'Product not found.' });
      }
      return sendJson(res, 200, { product: formatProductRow(result.rows[0]) });
    } catch (err) {
      console.error('GET /api/products/[id] error:', err.message);
      return sendJson(res, 500, { error: 'Failed to retrieve product.' });
    }
  }

  if (req.method === 'PUT') {
    let body;
    try {
      body = await readJsonBody(req, 1024 * 1024);
    } catch (err) {
      return sendJson(res, err.statusCode || 400, { error: err.message });
    }

    const { errors, data } = validateProductInput(body, { requireImage: false });
    if (errors.length > 0) {
      return sendJson(res, 400, { error: errors[0], errors });
    }

    try {
      let result;
      if (data.image) {
        result = await query(
          `UPDATE products
           SET sku = $1, name = $2, category = $3, brand = $4, unit_price = $5,
               quantity = $6, reorder_level = $7, supplier = $8,
               warehouse_location = $9, status = $10,
               image_mime = $11, image_data = $12, updated_at = NOW()
           WHERE id = $13
           RETURNING id, sku, name, category, brand, unit_price, quantity,
                     reorder_level, supplier, warehouse_location, status,
                     image_mime, created_at, updated_at`,
          [
            data.sku,
            data.name,
            data.category,
            data.brand,
            data.unit_price,
            data.quantity,
            data.reorder_level,
            data.supplier,
            data.warehouse_location,
            data.status,
            data.image.mime,
            data.image.buffer,
            id,
          ]
        );
      } else {
        result = await query(
          `UPDATE products
           SET sku = $1, name = $2, category = $3, brand = $4, unit_price = $5,
               quantity = $6, reorder_level = $7, supplier = $8,
               warehouse_location = $9, status = $10, updated_at = NOW()
           WHERE id = $11
           RETURNING id, sku, name, category, brand, unit_price, quantity,
                     reorder_level, supplier, warehouse_location, status,
                     image_mime, created_at, updated_at`,
          [
            data.sku,
            data.name,
            data.category,
            data.brand,
            data.unit_price,
            data.quantity,
            data.reorder_level,
            data.supplier,
            data.warehouse_location,
            data.status,
            id,
          ]
        );
      }

      if (result.rows.length === 0) {
        return sendJson(res, 404, { error: 'Product not found.' });
      }
      return sendJson(res, 200, { product: formatProductRow(result.rows[0]) });
    } catch (err) {
      if (err.code === '23505') {
        return sendJson(res, 409, { error: 'Another product already uses this SKU.' });
      }
      console.error('PUT /api/products/[id] error:', err.message);
      return sendJson(res, 500, { error: 'Failed to update product.' });
    }
  }

  if (req.method === 'DELETE') {
    try {
      const result = await query('DELETE FROM products WHERE id = $1 RETURNING id', [id]);
      if (result.rows.length === 0) {
        return sendJson(res, 404, { error: 'Product not found.' });
      }
      return sendJson(res, 200, { deleted: true, id: result.rows[0].id });
    } catch (err) {
      console.error('DELETE /api/products/[id] error:', err.message);
      return sendJson(res, 500, { error: 'Failed to delete product.' });
    }
  }

  res.setHeader('Allow', 'GET, PUT, DELETE');
  return sendJson(res, 405, { error: 'Method not allowed.' });
};
