const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db/db');
const { authMiddleware, signToken, resolveUser } = require('../lib/auth');
const { todayStr } = require('../lib/helpers');
const { wrap } = require('../lib/handler');

const router = express.Router();

router.post(
  '/login',
  wrap(async (req, res) => {
    const username = String(req.body.username || '').trim();
    const password = String(req.body.password || '');
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required.' });
    }
    const row = await db.get(
      `SELECT c.*, u.full_name, u.base_role, u.phone, u.status
       FROM credentials c JOIN users u ON u.id = c.user_id
       WHERE c.username = $1`,
      [username]
    );
    if (!row || !bcrypt.compareSync(password, row.password_hash)) {
      return res.status(401).json({ error: 'Invalid username or password.' });
    }
    if (row.scope === 'day' && row.date !== todayStr()) {
      return res.status(401).json({
        error: 'These credentials are only valid on their assigned day.',
      });
    }
    const user = await resolveUser(row.user_id);
    if (!user) return res.status(401).json({ error: 'Invalid username or password.' });
    const token = signToken(user.id);
    res.json({ token, user, today: todayStr() });
  })
);

router.get('/me', authMiddleware, (req, res) => {
  res.json({ user: req.user, today: todayStr() });
});

module.exports = router;
