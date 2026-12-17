const { requireAuth } = require('../../lib/auth');
const { sendJson } = require('../../lib/http');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  const user = requireAuth(req, res);
  if (!user) return;

  return sendJson(res, 200, { user });
};
