const { query } = require('../../../lib/db');
const { requireAuth } = require('../../../lib/auth');
const { ALLOWED_IMAGE_MIMES } = require('../../../lib/validate');
const { sendJson, extractIdFromReq } = require('../../../lib/http');

module.exports = async function handler(req, res) {
  const user = requireAuth(req, res);
  if (!user) return;

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  const id = extractIdFromReq(req);
  if (!id) {
    return sendJson(res, 400, { error: 'Invalid product ID.' });
  }

  try {
    const result = await query(
      'SELECT image_mime, image_data FROM products WHERE id = $1',
      [id]
    );
    if (result.rows.length === 0) {
      return sendJson(res, 404, { error: 'Image not found.' });
    }

    const row = result.rows[0];
    const mime = ALLOWED_IMAGE_MIMES.has(row.image_mime) ? row.image_mime : 'application/octet-stream';
    const buffer = Buffer.isBuffer(row.image_data)
      ? row.image_data
      : Buffer.from(row.image_data);

    res.statusCode = 200;
    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=60');
    res.end(buffer);
  } catch (err) {
    console.error('GET /api/products/[id]/image error:', err.message);
    return sendJson(res, 500, { error: 'Failed to retrieve product image.' });
  }
};
