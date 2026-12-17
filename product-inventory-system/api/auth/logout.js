const { clearSessionCookie, getAuthenticatedUser } = require('../../lib/auth');
const { sendJson } = require('../../lib/http');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  const user = getAuthenticatedUser(req);
  const cookie = clearSessionCookie();
  if (!user) {
    return sendJson(res, 401, { error: 'Authentication required.' }, { 'Set-Cookie': cookie });
  }

  return sendJson(res, 200, { loggedOut: true }, { 'Set-Cookie': cookie });
};
