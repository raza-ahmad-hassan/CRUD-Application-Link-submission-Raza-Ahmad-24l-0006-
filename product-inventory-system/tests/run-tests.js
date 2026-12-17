const assert = require('assert');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const bcrypt = require('bcryptjs');

// Configure test-only environment variables before importing app modules
process.env.SESSION_SECRET = 'test_only_ephemeral_secret_for_automated_suite_at_least_32_chars';
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/testdb?sslmode=disable';

const { signSessionToken, verifySessionToken, buildSessionCookie } = require('../lib/auth');
const { validateProductInput, validateImageDataUrl } = require('../lib/validate');
const { createServer } = require('../dev-server');

function makeValidPngBuffer() {
  function crc32(buf) {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c ^= buf[i];
      for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
    return (c ^ 0xffffffff) >>> 0;
  }
  function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(2, 0);
  ihdr.writeUInt32BE(2, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const raw = Buffer.from([0, 255, 0, 0, 255, 0, 0, 0, 0, 0, 255, 0, 0, 255]);
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function setupInMemoryDb(adminHash) {
  const state = {
    users: [
      {
        id: 1,
        username: 'admin',
        password_hash: adminHash,
        full_name: 'Raza Ahmad',
        role: 'admin',
      },
    ],
    products: [
      {
        id: 1,
        sku: 'SKU-1001',
        name: 'Sample Mouse',
        category: 'Peripherals',
        brand: 'Logitech',
        unit_price: 49.99,
        quantity: 12,
        reorder_level: 5,
        supplier: 'Peripha Co.',
        warehouse_location: 'Aisle B-1',
        status: 'In Stock',
        image_mime: 'image/png',
        image_data: makeValidPngBuffer(),
        created_at: new Date(),
        updated_at: new Date(),
      },
    ],
    nextProductId: 2,
  };

  globalThis.__pisTestQuery = async (sql, params = []) => {
    const normalized = sql.replace(/\s+/g, ' ').trim();

    if (normalized.startsWith('SELECT id, username, password_hash, full_name, role FROM users WHERE username = $1')) {
      const user = state.users.find((u) => u.username === params[0]);
      return { rows: user ? [user] : [] };
    }

    if (normalized.startsWith('SELECT id, sku, name, category, brand, unit_price, quantity') && normalized.includes('WHERE status = $1')) {
      return {
        rows: state.products.filter((p) => p.status === params[0]).sort((a, b) => b.id - a.id),
      };
    }

    if (normalized.startsWith('SELECT id, sku, name, category, brand, unit_price, quantity') && normalized.includes('WHERE id = $1')) {
      const item = state.products.find((p) => p.id === params[0]);
      return { rows: item ? [item] : [] };
    }

    if (normalized.startsWith('SELECT id, sku, name, category, brand, unit_price, quantity')) {
      return { rows: [...state.products].sort((a, b) => b.id - a.id) };
    }

    if (normalized.includes('AS total_products')) {
      const total_products = state.products.length;
      const total_units = state.products.reduce((acc, p) => acc + p.quantity, 0);
      const total_value = state.products.reduce((acc, p) => acc + p.unit_price * p.quantity, 0);
      const in_stock_count = state.products.filter((p) => p.status === 'In Stock').length;
      const low_stock_count = state.products.filter((p) => p.status === 'Low Stock').length;
      const out_of_stock_count = state.products.filter((p) => p.status === 'Out of Stock').length;
      const discontinued_count = state.products.filter((p) => p.status === 'Discontinued').length;
      return {
        rows: [
          {
            total_products,
            total_units,
            total_value: total_value.toFixed(2),
            in_stock_count,
            low_stock_count,
            out_of_stock_count,
            discontinued_count,
          },
        ],
      };
    }

    if (normalized.startsWith('INSERT INTO products')) {
      if (state.products.some((p) => p.sku === params[0])) {
        const err = new Error('duplicate key');
        err.code = '23505';
        throw err;
      }
      const now = new Date();
      const row = {
        id: state.nextProductId++,
        sku: params[0],
        name: params[1],
        category: params[2],
        brand: params[3],
        unit_price: params[4],
        quantity: params[5],
        reorder_level: params[6],
        supplier: params[7],
        warehouse_location: params[8],
        status: params[9],
        image_mime: params[10],
        image_data: params[11],
        created_at: now,
        updated_at: now,
      };
      state.products.push(row);
      return { rows: [row] };
    }

    if (normalized.startsWith('UPDATE products SET sku = $1') && normalized.includes('image_mime = $11')) {
      const id = params[12];
      const idx = state.products.findIndex((p) => p.id === id);
      if (idx === -1) return { rows: [] };
      if (state.products.some((p) => p.sku === params[0] && p.id !== id)) {
        const err = new Error('duplicate key');
        err.code = '23505';
        throw err;
      }
      Object.assign(state.products[idx], {
        sku: params[0],
        name: params[1],
        category: params[2],
        brand: params[3],
        unit_price: params[4],
        quantity: params[5],
        reorder_level: params[6],
        supplier: params[7],
        warehouse_location: params[8],
        status: params[9],
        image_mime: params[10],
        image_data: params[11],
        updated_at: new Date(),
      });
      return { rows: [state.products[idx]] };
    }

    if (normalized.startsWith('UPDATE products SET sku = $1')) {
      const id = params[10];
      const idx = state.products.findIndex((p) => p.id === id);
      if (idx === -1) return { rows: [] };
      if (state.products.some((p) => p.sku === params[0] && p.id !== id)) {
        const err = new Error('duplicate key');
        err.code = '23505';
        throw err;
      }
      Object.assign(state.products[idx], {
        sku: params[0],
        name: params[1],
        category: params[2],
        brand: params[3],
        unit_price: params[4],
        quantity: params[5],
        reorder_level: params[6],
        supplier: params[7],
        warehouse_location: params[8],
        status: params[9],
        updated_at: new Date(),
      });
      return { rows: [state.products[idx]] };
    }

    if (normalized.startsWith('DELETE FROM products WHERE id = $1')) {
      const idx = state.products.findIndex((p) => p.id === params[0]);
      if (idx === -1) return { rows: [] };
      const [removed] = state.products.splice(idx, 1);
      return { rows: [{ id: removed.id }] };
    }

    if (normalized.startsWith('SELECT image_mime, image_data FROM products WHERE id = $1')) {
      const item = state.products.find((p) => p.id === params[0]);
      return { rows: item ? [{ image_mime: item.image_mime, image_data: item.image_data }] : [] };
    }

    throw new Error('Unhandled SQL in mock DB: ' + normalized);
  };

  return state;
}

function runFrontendComplianceChecks() {
  const root = path.join(__dirname, '..');
  const htmlFiles = ['public/index.html', 'public/login.html'];
  for (const rel of htmlFiles) {
    const html = fs.readFileSync(path.join(root, rel), 'utf8');
    assert(!/https?:\/\//i.test(html), `${rel} must not contain any CDN links`);
    assert(!/\sstyle\s*=/i.test(html), `${rel} must not contain inline style attributes`);
    assert(!/<style[\s>]/i.test(html), `${rel} must not contain <style> tags`);
    assert(!/styles\.css/i.test(html), `${rel} must not reference styles.css`);
  }

  const jsFiles = ['public/js/app.js', 'public/js/login.js', 'public/js/theme.js'];
  for (const rel of jsFiles) {
    const js = fs.readFileSync(path.join(root, rel), 'utf8');
    assert(!/\sstyle\s*=/i.test(js), `${rel} must not emit inline style attributes`);
    assert(!/\.css\(/i.test(js), `${rel} must not call jQuery .css()`);
  }

  const requiredVendor = [
    'public/vendor/bootstrap.min.css',
    'public/vendor/bootstrap.bundle.min.js',
    'public/vendor/jquery.min.js',
    'public/vendor/dataTables.min.js',
    'public/vendor/dataTables.bootstrap5.min.css',
    'public/vendor/dataTables.bootstrap5.min.js',
  ];
  for (const rel of requiredVendor) {
    assert(fs.existsSync(path.join(root, rel)), `Missing local vendor asset: ${rel}`);
  }
}

function runUnitTests() {
  const token = signSessionToken({ id: 1, username: 'admin', full_name: 'Raza Ahmad', role: 'admin' });
  const verified = verifySessionToken(token);
  assert.strictEqual(verified.username, 'admin');
  assert.strictEqual(verifySessionToken(token + 'tampered'), null);

  const cookieStr = buildSessionCookie(token);
  assert(cookieStr.includes('HttpOnly'), 'Cookie must include HttpOnly');
  assert(cookieStr.includes('Secure'), 'Cookie must include Secure');
  assert(cookieStr.includes('SameSite=Lax'), 'Cookie must include SameSite=Lax');

  const validPngDataUrl = 'data:image/png;base64,' + makeValidPngBuffer().toString('base64');
  assert(validateImageDataUrl(validPngDataUrl).mime === 'image/png');

  const spoofedPng = 'data:image/png;base64,' + Buffer.from('<script>alert(1)</script>').toString('base64');
  assert(validateImageDataUrl(spoofedPng).error, 'Spoofed PNG magic bytes must be rejected');

  const oversizedPng = 'data:image/png;base64,' + Buffer.alloc(501 * 1024, 0x89).toString('base64');
  assert(validateImageDataUrl(oversizedPng).error, 'Images over 500 KB must be rejected');

  const badProduct = validateProductInput({ sku: 'bad sku!', name: 'A' }, { requireImage: true });
  assert(badProduct.errors.length > 0, 'Invalid product input must fail validation');
}

async function runHttpIntegrationTests() {
  const testPassword = 'TestAdmin#2026!';
  const adminHash = await bcrypt.hash(testPassword, 10);
  setupInMemoryDb(adminHash);

  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Unauthenticated API access must return 401 on every protected route
    for (const [method, url] of [
      ['GET', '/api/auth/me'],
      ['GET', '/api/products'],
      ['POST', '/api/products'],
      ['GET', '/api/products/1'],
      ['PUT', '/api/products/1'],
      ['DELETE', '/api/products/1'],
      ['GET', '/api/products/1/image'],
    ]) {
      const r = await fetch(`${baseUrl}${url}`, { method });
      assert.strictEqual(r.status, 401, `${method} ${url} should return 401 without session`);
    }

    // 2. Wrong password returns 401
    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'wrong' }),
    });
    assert.strictEqual(badLogin.status, 401);

    // 3. Valid login sets signed HttpOnly + Secure cookie
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: testPassword }),
    });
    assert.strictEqual(loginRes.status, 200);
    const setCookie = loginRes.headers.get('set-cookie') || '';
    assert(setCookie.includes('HttpOnly'), 'Login cookie must include HttpOnly');
    assert(setCookie.includes('Secure'), 'Login cookie must include Secure');
    const cookieHeader = setCookie.split(';')[0];

    // 4. /api/auth/me works with cookie
    const meRes = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookieHeader } });
    assert.strictEqual(meRes.status, 200);
    const meBody = await meRes.json();
    assert.strictEqual(meBody.user.username, 'admin');

    // 5. GET /api/products returns seeded item and summary
    const listRes = await fetch(`${baseUrl}/api/products`, { headers: { Cookie: cookieHeader } });
    assert.strictEqual(listRes.status, 200);
    const listBody = await listRes.json();
    assert.strictEqual(listBody.products.length, 1);
    assert.strictEqual(listBody.summary.totalProducts, 1);

    // 6. POST /api/products with image upload creates record
    const pngDataUrl = 'data:image/png;base64,' + makeValidPngBuffer().toString('base64');
    const createRes = await fetch(`${baseUrl}/api/products`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({
        sku: 'SKU-2001',
        name: '<script>alert(1)</script> Router',
        category: 'Networking',
        brand: 'Asus',
        unit_price: 129.99,
        quantity: 7,
        reorder_level: 3,
        supplier: 'NetCo',
        warehouse_location: 'Rack A-2',
        status: 'In Stock',
        imageData: pngDataUrl,
      }),
    });
    assert.strictEqual(createRes.status, 201);
    const created = await createRes.json();
    const newId = created.product.id;

    // 7. Fetch stored image from /api/products/:id/image
    const imgRes = await fetch(`${baseUrl}/api/products/${newId}/image`, {
      headers: { Cookie: cookieHeader },
    });
    assert.strictEqual(imgRes.status, 200);
    assert.strictEqual(imgRes.headers.get('content-type'), 'image/png');
    const imgBuf = Buffer.from(await imgRes.arrayBuffer());
    assert(imgBuf.length > 0 && imgBuf[0] === 0x89);

    // 8. PUT /api/products/:id updates record without replacing image
    const updateRes = await fetch(`${baseUrl}/api/products/${newId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({
        sku: 'SKU-2001',
        name: 'Updated Router',
        category: 'Networking',
        brand: 'Asus',
        unit_price: 139.99,
        quantity: 2,
        reorder_level: 5,
        supplier: 'NetCo',
        warehouse_location: 'Rack A-2',
        status: 'Low Stock',
      }),
    });
    assert.strictEqual(updateRes.status, 200);
    const updated = await updateRes.json();
    assert.strictEqual(updated.product.status, 'Low Stock');

    // 9. DELETE /api/products/:id removes record
    const delRes = await fetch(`${baseUrl}/api/products/${newId}`, {
      method: 'DELETE',
      headers: { Cookie: cookieHeader },
    });
    assert.strictEqual(delRes.status, 200);

    // 10. Verify static files and CSP header
    const pageRes = await fetch(`${baseUrl}/`);
    assert.strictEqual(pageRes.status, 200);
    assert(pageRes.headers.get('content-security-policy').includes("script-src 'self'"));

    // 11. Logout clears cookie and blocks subsequent requests
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: cookieHeader },
    });
    assert.strictEqual(logoutRes.status, 200);
    const clearedCookie = logoutRes.headers.get('set-cookie') || '';
    assert(clearedCookie.includes('Max-Age=0'), 'Logout must expire cookie');

    const postLogoutMe = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: clearedCookie.split(';')[0] },
    });
    assert.strictEqual(postLogoutMe.status, 401);
  } finally {
    delete globalThis.__pisTestQuery;
    await new Promise((resolve) => server.close(resolve));
  }
}

async function main() {
  runFrontendComplianceChecks();
  console.log('PASS: Frontend compliance checks (no CDN, no styles.css, no inline styles, local vendor assets present)');
  runUnitTests();
  console.log('PASS: Unit tests (signed session tokens, HttpOnly/Secure cookie flags, validation, image magic bytes & 500KB limit)');
  await runHttpIntegrationTests();
  console.log('PASS: HTTP API integration tests (401 auth enforcement, login, create + image upload, image fetch, edit, delete, logout)');
}

main().catch((err) => {
  console.error('TEST FAILURE:', err);
  process.exit(1);
});
