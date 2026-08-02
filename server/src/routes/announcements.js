const express = require('express');
const db = require('../db/db');
const { authMiddleware, requireRole } = require('../lib/auth');
const { now } = require('../lib/helpers');
const { getIO } = require('../lib/io');
const { wrap } = require('../lib/handler');

const router = express.Router();

router.get(
  '/',
  authMiddleware,
  wrap(async (req, res) => {
    const announcements = await db.query(
      `SELECT a.id, a.message, a.pinned, a.created_at, u.id AS author_id, u.full_name AS author_name
       FROM announcements a LEFT JOIN users u ON u.id = a.author_id
       ORDER BY a.pinned DESC, a.id DESC LIMIT 100`
    );
    res.json({ announcements });
  })
);

router.post(
  '/',
  authMiddleware,
  requireRole('admin', 'helper'),
  wrap(async (req, res) => {
    const message = String(req.body.message || '').trim();
    if (!message) return res.status(400).json({ error: 'Message is required.' });
    const pinned = req.body.pinned ? 1 : 0;
    const r = await db.run(
      'INSERT INTO announcements (author_id, message, pinned, created_at) VALUES ($1, $2, $3, $4) RETURNING id',
      [req.user.id, message, pinned, now()]
    );
    const row = await db.get(
      `SELECT a.id, a.message, a.pinned, a.created_at, u.id AS author_id, u.full_name AS author_name
       FROM announcements a LEFT JOIN users u ON u.id = a.author_id WHERE a.id = $1`,
      [r.id]
    );
    const io = getIO();
    if (io) io.emit('announcement:new', row);
    res.json({ announcement: row });
  })
);

router.delete(
  '/:id',
  authMiddleware,
  requireRole('admin', 'helper'),
  wrap(async (req, res) => {
    await db.run('DELETE FROM announcements WHERE id = $1', [Number(req.params.id)]);
    res.json({ ok: true });
  })
);

module.exports = router;
