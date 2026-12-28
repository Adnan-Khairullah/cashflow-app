const express = require('express');
const multer = require('multer');
const { getOne, getAll, call } = require('../db');
const { MAX_BYTES, isJpeg, photoPath, savePhoto, removePhoto, deleteApprovedPhotos, getPhotoLink } = require('../photos');
const { asyncRoute, requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_BYTES, files: 1 } });
const REJECTION_REASONS = ['Wrong Amount', 'Blurry Bill', 'Duplicate Bill', 'Invalid Expense', 'Other'];

router.use(requireAuth);

// The storage path stays on the server; the browser asks for a link when needed.
function toClientBill({ image_path, photo_deleted_at, ...bill }) {
  return { ...bill, has_photo: Boolean(image_path), photo_deleted: Boolean(photo_deleted_at) };
}

// Only bills this user is allowed to see
function visibleTo(user) {
  if (user.role === 'admin') return {};
  return user.role === 'contractor' ? { contractor_id: user.user_id } : { laborer_id: user.user_id };
}

// Loads :id into req.bill, answering 404 for bills the user may not see
const loadBill = asyncRoute(async (req, res, next) => {
  const bill = /^\d{1,15}$/.test(req.params.id) && await getOne('bill_details', 'id', req.params.id);
  const allowed = bill && Object.entries(visibleTo(req.user)).every(([key, value]) => bill[key] === value);
  if (!allowed) return res.status(404).json({ error: 'Bill not found' });
  req.bill = bill;
  next();
});

// GET /api/bills/stats/summary — Dashboard stats (defined before /:id)
router.get('/stats/summary', asyncRoute(async (req, res) => {
  res.json(await call('dashboard_stats', { p_user_id: req.user.user_id }));
}));

// POST /api/bills — Submit a bill
router.post('/', requireRole('laborer'), upload.single('photo'), asyncRoute(async (req, res) => {
  const { amount, note, send_id } = req.body;
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(amount || '') || Number(amount) <= 0) {
    return res.status(400).json({ error: 'Valid amount is required' });
  }
  if (!req.file) return res.status(400).json({ error: 'Bill photo is required' });
  if (!isJpeg(req.file.buffer)) return res.status(400).json({ error: 'Photo must be a JPEG image' });

  if (send_id !== undefined && !/^[0-9a-f-]{36}$/.test(send_id)) {
    return res.status(400).json({ error: 'Bill could not be sent. Please try again.' });
  }

  const path = photoPath(req.user.user_id, send_id);
  const alreadySent = await getOne('bill_details', 'image_path', path);
  if (alreadySent) return res.json({ success: true, bill: toClientBill(alreadySent) });

  await savePhoto(path, req.file.buffer);
  try {
    const bill = await call('create_bill', {
      p_laborer_id: req.user.user_id,
      p_image_path: path,
      p_amount: Number(amount),
      p_note: String(note || '').slice(0, 500),
    });
    res.json({ success: true, bill });
  } catch (err) {
    // The same bill, sent twice at once, may have just been saved with this photo
    const saved = await getOne('bill_details', 'image_path', path);
    if (saved) return res.json({ success: true, bill: toClientBill(saved) });
    await removePhoto(path);
    throw err;
  }
}));

// GET /api/bills — Most recent bills, optionally ?status=
router.get('/', asyncRoute(async (req, res) => {
  const filters = visibleTo(req.user);
  if (typeof req.query.status === 'string') filters.status = req.query.status;
  const limit = Number(req.query.limit);
  const bills = await getAll('bill_details', {
    filters, orderBy: 'id', ascending: false,
    limit: Number.isInteger(limit) && limit > 0 && limit < 500 ? limit : undefined,
  });
  res.json({ bills: bills.map(toClientBill) });
}));

// GET /api/bills/:id — Single bill
router.get('/:id', loadBill, (req, res) => {
  res.json({ bill: toClientBill(req.bill) });
});

// GET /api/bills/:id/photo — Link that expires after a few minutes
router.get('/:id/photo', loadBill, asyncRoute(async (req, res) => {
  if (!req.bill.image_path) return res.status(404).json({ error: 'This bill has no photo' });
  res.json({ url: await getPhotoLink(req.bill.image_path) });
}));

async function review(req, res, approve, reason) {
  const status = await call('review_bill', {
    p_bill_id: req.bill.id,
    p_actor: req.user.user_id,
    p_approve: approve,
    p_reason: reason,
  });
  if (status === 'approved') await deleteApprovedPhotos(req.user.user_id);
  res.json({ success: true, status });
}

// PATCH /api/bills/:id/approve
router.patch('/:id/approve', requireRole('contractor', 'admin'), loadBill,
  asyncRoute((req, res) => review(req, res, true, null)));

// PATCH /api/bills/:id/reject
router.patch('/:id/reject', requireRole('contractor', 'admin'), loadBill, asyncRoute((req, res) => {
  if (!REJECTION_REASONS.includes(req.body.reason)) {
    return res.status(400).json({ error: 'Choose a valid rejection reason' });
  }
  return review(req, res, false, req.body.reason);
}));

module.exports = router;
