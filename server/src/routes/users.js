const express = require('express');
const db = require('../db/db');
const { authMiddleware } = require('../lib/auth');
const { wrap } = require('../lib/handler');

const router = express.Router();

router.get(
  '/',
  authMiddleware,
  wrap(async (req, res) => {
    const users = await db.query(
      'SELECT id, full_name, base_role, status FROM users WHERE id <> $1 ORDER BY full_name',
      [req.user.id]
    );
    res.json({ users });
  })
);

router.get(
  '/status',
  authMiddleware,
  wrap(async (req, res) => {
    const users = await db.query(
      'SELECT id, full_name, base_role, status FROM users WHERE id <> $1 ORDER BY full_name',
      [req.user.id]
    );
    res.json({ users });
  })
);

router.put(
  '/me/status',
  authMiddleware,
  wrap(async (req, res) => {
    const status = String(req.body.status || '');
    if (!['online', 'in_lab', 'outside'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status.' });
    }
    await db.run('UPDATE users SET status = $1 WHERE id = $2', [status, req.user.id]);
    res.json({ ok: true, status });
  })
);

module.exports = router;
