const express = require('express');
const bcrypt = require('bcryptjs');
const { getOne, insert, call } = require('../db');
const { createSession, clearSession } = require('../session');
const { asyncRoute, requireSession } = require('../middleware/auth');
const { isValidPassword, PASSWORD_RULE } = require('../passwords');

const router = express.Router();

router.post('/login', asyncRoute(async (req, res) => {
  const { username, password } = req.body;
  if (typeof username !== 'string' || typeof password !== 'string' || !username || !password) {
    return res.status(400).json({ error: 'Username and password required' });
  }

  const name = username.trim().slice(0, 100);
  if (!await call('count_login_attempt', { p_username: name })) {
    return res.status(429).json({ error: 'Too many wrong passwords. Wait 15 minutes, or ask your admin to reset your password.' });
  }

  // Phones like to capitalise the first letter; usernames from "Add user" are in small letters
  const user = await getOne('users', 'username', name) || await getOne('users', 'username', name.toLowerCase());
  if (!user || !user.active || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: 'Invalid username or password' });
  }

  await call('clear_login_attempts', { p_username: name });
  await insert('audit_logs', { entity_type: 'user', entity_id: user.user_id, action: 'login', performed_by: user.user_id });
  createSession(res, user);
  res.json({ success: true });
}));

// POST /api/auth/password — Choose your own password; signs out your other devices
router.post('/password', requireSession, asyncRoute(async (req, res) => {
  const { current_password, new_password } = req.body;
  const { user } = req;

  // Someone on a temporary password has just signed in with it, so it isn't asked for again
  if (!user.must_change_password &&
      !(typeof current_password === 'string' && await bcrypt.compare(current_password, user.password_hash))) {
    return res.status(400).json({ error: 'Current password is wrong' });
  }
  if (!isValidPassword(new_password)) {
    return res.status(400).json({ error: PASSWORD_RULE });
  }
  if (await bcrypt.compare(new_password, user.password_hash)) {
    return res.status(400).json({ error: 'Choose a different password from the one you have now' });
  }

  const session_version = await call('change_own_password', {
    p_user_id: user.user_id,
    p_password_hash: await bcrypt.hash(new_password, 10),
  });
  createSession(res, { ...user, session_version });
  res.json({ success: true });
}));

// POST /api/auth/logout — Signs the user out on all their devices
router.post('/logout', requireSession, asyncRoute(async (req, res) => {
  await call('sign_out', { p_user_id: req.user.user_id });
  clearSession(res);
  res.json({ success: true });
}));

router.get('/me', requireSession, asyncRoute(async (req, res) => {
  const { current_balance, ...user } = await getOne('user_directory', 'user_id', req.user.user_id);
  res.json({ user, balance: current_balance, must_change_password: req.user.must_change_password });
}));

module.exports = router;
