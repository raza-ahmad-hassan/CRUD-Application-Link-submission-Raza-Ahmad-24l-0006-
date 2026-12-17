const { query } = require('../../lib/db');
const { requireAuth } = require('../../lib/auth');
const { STATUSES, validateProductInput } = require('../../lib/validate');
const { sendJson, readJsonBody } = require('../../lib/http');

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

  if (req.method === 'GET') {
    try {
      const rawStatus = req.query && typeof req.query.status === 'string' ? req.query.status.trim() : '';
      let filterStatus = null;
      if (rawStatus && rawStatus !== 'All') {
        if (!STATUSES.includes(rawStatus)) {
          return sendJson(res, 400, { error: 'Invalid status filter.' });
        }
        filterStatus = rawStatus;
      }

      const listSql = filterStatus
        ? `SELECT id, sku, name, category, brand, unit_price, quantity, reorder_level,
                  supplier, warehouse_location, status, image_mime, created_at, updated_at
           FROM products
           WHERE status = $1
           ORDER BY id DESC`
        : `SELECT id, sku, name, category, brand, unit_price, quantity, reorder_level,
                  supplier, warehouse_location, status, image_mime, created_at, updated_at
           FROM products
           ORDER BY id DESC`;

      const listParams = filterStatus ? [filterStatus] : [];
      const [listResult, summaryResult] = await Promise.all([
        query(listSql, listParams),
        query(`
          SELECT
            COUNT(*)::int AS total_products,
            COALESCE(SUM(quantity), 0)::bigint AS total_units,
            COALESCE(SUM(unit_price * quantity), 0)::numeric(14,2) AS total_value,
            COUNT(*) FILTER (WHERE status = 'In Stock')::int AS in_stock_count,
            COUNT(*) FILTER (WHERE status = 'Low Stock')::int AS low_stock_count,
            COUNT(*) FILTER (WHERE status = 'Out of Stock')::int AS out_of_stock_count,
            COUNT(*) FILTER (WHERE status = 'Discontinued')::int AS discontinued_count
          FROM products
        `),
      ]);

      const s = summaryResult.rows[0] || {};
      return sendJson(res, 200, {
        products: listResult.rows.map(formatProductRow),
        summary: {
          totalProducts: Number(s.total_products || 0),
          totalUnits: Number(s.total_units || 0),
          totalInventoryValue: Number(s.total_value || 0),
          inStockCount: Number(s.in_stock_count || 0),
          lowStockCount: Number(s.low_stock_count || 0),
          outOfStockCount: Number(s.out_of_stock_count || 0),
          discontinuedCount: Number(s.discontinued_count || 0),
        },
      });
    } catch (err) {
      console.error('GET /api/products error:', err.message);
      return sendJson(res, 500, { error: 'Failed to load products.' });
    }
  }

  if (req.method === 'POST') {
    let body;
    try {
      body = await readJsonBody(req, 1024 * 1024);
    } catch (err) {
      return sendJson(res, err.statusCode || 400, { error: err.message });
    }

    const { errors, data } = validateProductInput(body, { requireImage: true });
    if (errors.length > 0) {
      return sendJson(res, 400, { error: errors[0], errors });
    }

    try {
      const result = await query(
        `INSERT INTO products (
           sku, name, category, brand, unit_price, quantity,
           reorder_level, supplier, warehouse_location, status,
           image_mime, image_data
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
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
        ]
      );

      return sendJson(res, 201, { product: formatProductRow(result.rows[0]) });
    } catch (err) {
      if (err.code === '23505') {
        return sendJson(res, 409, { error: 'A product with this SKU already exists.' });
      }
      console.error('POST /api/products error:', err.message);
      return sendJson(res, 500, { error: 'Failed to create product.' });
    }
  }

  res.setHeader('Allow', 'GET, POST');
  return sendJson(res, 405, { error: 'Method not allowed.' });
};
