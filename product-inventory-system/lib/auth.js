const crypto = require('crypto');

const COOKIE_NAME = 'pis_session';
const SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 hours

function getSessionSecret() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('SESSION_SECRET environment variable must be set and at least 32 characters long.');
  }
  return secret;
}

function signSessionToken(user) {
  const secret = getSessionSecret();
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    uid: user.id,
    username: user.username,
    fullName: user.full_name || user.fullName || user.username,
    role: user.role || 'admin',
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token) {
  if (!token || typeof token !== 'string') {
    return null;
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) {
    return null;
  }

  let secret;
  try {
    secret = getSessionSecret();
  } catch {
    return null;
  }

  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    return null;
  }
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  try {
    const data = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    const now = Math.floor(Date.now() / 1000);
    if (!data || typeof data.uid !== 'number' || typeof data.exp !== 'number' || data.exp <= now) {
      return null;
    }
    return {
      id: data.uid,
      username: String(data.username || ''),
      fullName: String(data.fullName || ''),
      role: String(data.role || 'admin'),
    };
  } catch {
    return null;
  }
}

function parseCookies(req) {
  const header = req.headers && req.headers.cookie;
  const cookies = {};
  if (!header || typeof header !== 'string') {
    return cookies;
  }
  const pairs = header.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

function buildSessionCookie(token, maxAgeSeconds = SESSION_TTL_SECONDS) {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (process.env.COOKIE_SECURE !== 'false') {
    parts.push('Secure');
  }
  return parts.join('; ');
}

function clearSessionCookie() {
  return buildSessionCookie('', 0);
}

function getAuthenticatedUser(req) {
  const cookies = parseCookies(req);
  const token = cookies[COOKIE_NAME];
  return verifySessionToken(token);
}

function requireAuth(req, res) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    res.statusCode = 401;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify({ error: 'Authentication required.' }));
    return null;
  }
  return user;
}

module.exports = {
  COOKIE_NAME,
  SESSION_TTL_SECONDS,
  signSessionToken,
  verifySessionToken,
  parseCookies,
  buildSessionCookie,
  clearSessionCookie,
  getAuthenticatedUser,
  requireAuth,
};
