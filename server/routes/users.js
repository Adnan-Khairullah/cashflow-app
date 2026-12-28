const express = require('express');
const bcrypt = require('bcryptjs');
const { getAll, call } = require('../db');
const { asyncRoute, requireAuth, requireRole } = require('../middleware/auth');
const { isValidPassword, PASSWORD_RULE } = require('../passwords');

const router = express.Router();

router.use(requireAuth);

// POST /api/users/create — Create a contractor or laborer (admin only)
router.post('/create', requireRole('admin'), asyncRoute(async (req, res) => {
  const { username, password, full_name, phone, role, company_name, contractor_id } = req.body;

  if (!username || !password || !full_name || !role) {
    return res.status(400).json({ error: 'Username, password, full name, and role are required' });
  }
  if (!['contractor', 'laborer'].includes(role)) {
    return res.status(400).json({ error: 'Role must be contractor or laborer' });
  }
  if (!isValidPassword(password)) {
    return res.status(400).json({ error: PASSWORD_RULE });
  }

  const cleanUsername = String(username).trim();
  const user_id = await call('create_user', {
    p_username: cleanUsername,
    p_password_hash: await bcrypt.hash(password, 10),
    p_role: role,
    p_full_name: String(full_name).trim(),
    p_phone: phone || '',
    p_company_name: company_name || '',
    p_contractor_id: contractor_id || null,
    p_actor: req.user.user_id,
  });

  res.json({ success: true, user: { user_id, username: cleanUsername, full_name, role, phone: phone || '' } });
}));

// GET /api/users/laborers — Contractors see only theirs, admin sees all
router.get('/laborers', requireRole('contractor', 'admin'), asyncRoute(async (req, res) => {
  const filters = { role: 'laborer' };
  if (req.user.role === 'contractor') filters.contractor_id = req.user.user_id;
  res.json({ laborers: await getAll('user_directory', { filters, orderBy: 'full_name' }) });
}));

// GET /api/users/contractors — List contractors (admin only)
router.get('/contractors', requireRole('admin'), asyncRoute(async (req, res) => {
  const contractors = await getAll('user_directory', { filters: { role: 'contractor' }, orderBy: 'full_name' });
  res.json({ contractors });
}));

// GET /api/users/transactions — Transaction history, limited to what the role may see
router.get('/transactions', asyncRoute(async (req, res) => {
  const filters = {
    laborer: { user_id: req.user.user_id },
    contractor: { contractor_id: req.user.user_id },
    admin: {},
  }[req.user.role];
  const limit = 200;
  const transactions = await getAll('transaction_details', { filters, orderBy: 'id', ascending: false, limit });
  res.json({ transactions, limit });
}));

// GET /api/users/all — List all contractors and laborers (admin only)
router.get('/all', requireRole('admin'), asyncRoute(async (req, res) => {
  const users = await getAll('user_directory', { orderBy: 'user_id' });
  res.json({ users: users.filter(u => u.role !== 'admin') });
}));

// POST /api/users/:user_id/reset-password — Also signs the user out everywhere (admin only)
router.post('/:user_id/reset-password', requireRole('admin'), asyncRoute(async (req, res) => {
  const { password } = req.body;
  if (!isValidPassword(password)) {
    return res.status(400).json({ error: PASSWORD_RULE });
  }
  await call('reset_password', {
    p_user_id: req.params.user_id,
    p_password_hash: await bcrypt.hash(password, 10),
    p_actor: req.user.user_id,
  });
  res.json({ success: true });
}));

// POST /api/users/:user_id/payments — Record money paid to a laborer (admin only)
router.post('/:user_id/payments', requireRole('admin'), asyncRoute(async (req, res) => {
  const { amount, expected_balance, note } = req.body;
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(amount || '') || typeof expected_balance !== 'number') {
    return res.status(400).json({ error: 'Valid amount is required' });
  }
  const balance = await call('record_payment', {
    p_laborer_id: req.params.user_id,
    p_amount: Number(amount),
    p_expected_balance: expected_balance,
    p_note: String(note || '').slice(0, 500),
    p_actor: req.user.user_id,
  });
  res.json({ success: true, balance });
}));

// PATCH /api/users/:user_id/active — Turn an account off or on. Users are never
// deleted, so their bills, transactions and audit history stay complete.
router.patch('/:user_id/active', requireRole('admin'), asyncRoute(async (req, res) => {
  if (typeof req.body.active !== 'boolean') {
    return res.status(400).json({ error: 'Active must be true or false' });
  }
  await call('set_user_active', {
    p_user_id: req.params.user_id,
    p_active: req.body.active,
    p_actor: req.user.user_id,
  });
  res.json({ success: true });
}));

module.exports = router;
