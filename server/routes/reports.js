const express = require('express');
const { call } = require('../db');
const { asyncRoute, requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth, requireRole('admin'));

// GET /api/reports/expenses?month=2026-12&months=3 — Approved bills for 1 or 3 months ending with "month"
router.get('/expenses', asyncRoute(async (req, res) => {
  const { month, months = '1' } = req.query;
  if (typeof month !== 'string' || !/^20\d\d-(0[1-9]|1[0-2])$/.test(month)) {
    return res.status(400).json({ error: 'Choose a month' });
  }
  if (!['1', '3'].includes(months)) {
    return res.status(400).json({ error: 'Choose 1 or 3 months' });
  }
  res.json(await call('expense_summary', { p_last_month: `${month}-01`, p_months: Number(months) }));
}));

module.exports = router;
