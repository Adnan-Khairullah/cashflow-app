/**
 * Signed login cookie. Nothing is kept in server memory, because Vercel may
 * handle each request on a different machine.
 */
const crypto = require('crypto');
const config = require('./config');

const COOKIE = 'cashflow_session';
const DAY_MS = 24 * 60 * 60 * 1000;
// Counted from the last visit, so regular users stay signed in on their phone
const MAX_AGE_MS = 90 * DAY_MS;
const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: config.secureCookies, path: '/' };

function sign(payload) {
  return crypto.createHmac('sha256', config.sessionSecret).update(payload).digest('base64url');
}

function createSession(res, user) {
  const payload = Buffer.from(JSON.stringify({
    id: user.user_id,
    version: user.session_version,
    expires: Date.now() + MAX_AGE_MS,
  })).toString('base64url');
  res.cookie(COOKIE, `${payload}.${sign(payload)}`, { ...cookieOptions, maxAge: MAX_AGE_MS });
}

function clearSession(res) {
  res.clearCookie(COOKIE, cookieOptions);
}

function readSession(req) {
  const cookie = (req.headers.cookie || '').split(';').map(c => c.trim())
    .find(c => c.startsWith(`${COOKIE}=`));
  if (!cookie) return null;

  const [payload, signature] = cookie.slice(COOKIE.length + 1).split('.');
  if (!payload || !signature) return null;

  const expected = Buffer.from(sign(payload));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) return null;

  const session = JSON.parse(Buffer.from(payload, 'base64url').toString());
  return session.expires > Date.now() ? session : null;
}

// True once a day, so the 90 days start again without a new cookie on every request
function needsRenewal(session) {
  return session.expires - Date.now() < MAX_AGE_MS - DAY_MS;
}

module.exports = { createSession, clearSession, readSession, needsRenewal };
