const bcrypt = require('bcryptjs');
const { query } = require('../../lib/db');
const { signSessionToken, buildSessionCookie } = require('../../lib/auth');
const { sendJson, readJsonBody } = require('../../lib/http');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  let body;
  try {
    body = await readJsonBody(req, 16 * 1024);
  } catch (err) {
    return sendJson(res, err.statusCode || 400, { error: err.message });
  }

  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!username || !password || username.length > 80 || password.length > 200) {
    return sendJson(res, 400, { error: 'Username and password are required.' });
  }

  try {
    const result = await query(
      'SELECT id, username, password_hash, full_name, role FROM users WHERE username = $1 LIMIT 1',
      [username]
    );

    const user = result.rows[0];
    if (!user) {
      return sendJson(res, 401, { error: 'Invalid username or password.' });
    }

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      return sendJson(res, 401, { error: 'Invalid username or password.' });
    }

    const token = signSessionToken(user);
    return sendJson(
      res,
      200,
      {
        user: {
          id: user.id,
          username: user.username,
          fullName: user.full_name,
          role: user.role,
        },
      },
      { 'Set-Cookie': buildSessionCookie(token) }
    );
  } catch (err) {
    console.error('Login error:', err.message);
    return sendJson(res, 500, { error: 'Server authentication error.' });
  }
};
