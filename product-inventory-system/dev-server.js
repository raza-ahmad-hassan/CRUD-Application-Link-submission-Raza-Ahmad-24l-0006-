const http = require('http');
const fs = require('fs');
const path = require('path');

function loadDotEnv() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadDotEnv();

const loginHandler = require('./api/auth/login');
const logoutHandler = require('./api/auth/logout');
const meHandler = require('./api/auth/me');
const productsIndexHandler = require('./api/products/index');
const productDetailHandler = require('./api/products/[id]');
const productImageHandler = require('./api/products/[id]/image');

const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
  );
}

function createServer() {
  return http.createServer(async (req, res) => {
    setSecurityHeaders(res);

    const parsedUrl = new URL(req.url, 'http://localhost');
    let pathname = parsedUrl.pathname;

    req.query = {};
    for (const [k, v] of parsedUrl.searchParams.entries()) {
      req.query[k] = v;
    }

    if (pathname === '/api/auth/login') return loginHandler(req, res);
    if (pathname === '/api/auth/logout') return logoutHandler(req, res);
    if (pathname === '/api/auth/me') return meHandler(req, res);
    if (pathname === '/api/products' || pathname === '/api/products/') {
      return productsIndexHandler(req, res);
    }

    const imageMatch = pathname.match(/^\/api\/products\/([^/]+)\/image\/?$/);
    if (imageMatch) {
      req.query.id = imageMatch[1];
      return productImageHandler(req, res);
    }

    const detailMatch = pathname.match(/^\/api\/products\/([^/]+)\/?$/);
    if (detailMatch) {
      req.query.id = detailMatch[1];
      return productDetailHandler(req, res);
    }

    if (pathname === '/') pathname = '/index.html';
    if (pathname === '/login') pathname = '/login.html';

    const safeRel = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
    const filePath = path.join(PUBLIC_DIR, safeRel);
    if (!filePath.startsWith(PUBLIC_DIR)) {
      res.statusCode = 403;
      res.end('Forbidden');
      return;
    }

    fs.readFile(filePath, (err, content) => {
      if (err) {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.statusCode = 200;
      res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
      res.end(content);
    });
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const server = createServer();
  server.listen(port, '127.0.0.1', () => {
    console.log(`Product Inventory System dev server running at http://localhost:${port}`);
  });
}

module.exports = { createServer };
