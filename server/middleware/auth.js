/**
 * Authentication & authorization middleware
 */
const { getOne } = require('../db');
const { createSession, readSession, needsRenewal } = require('../session');

// Express 4 does not catch errors from async handlers by itself.
function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

// Loads the user on every request, so deactivation and password resets apply at once.
const requireSession = asyncRoute(async (req, res, next) => {
  const session = readSession(req);
  const user = session && await getOne('users', 'user_id', session.id);
  if (!user || !user.active || user.session_version !== session.version) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  if (needsRenewal(session)) createSession(res, user);
  req.user = user;
  next();
});

// Signed in, and no longer on a temporary password
const requireAuth = [requireSession, (req, res, next) => {
  if (req.user.must_change_password) {
    return res.status(403).json({ error: 'Create your own password first' });
  }
  next();
}];

// Use after requireAuth
function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  };
}

module.exports = { asyncRoute, requireSession, requireAuth, requireRole };
