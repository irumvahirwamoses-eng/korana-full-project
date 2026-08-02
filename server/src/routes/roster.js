const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db/db');
const { authMiddleware, requireRole } = require('../lib/auth');
const { now, randomPassword } = require('../lib/helpers');
const { uniqueUsername } = require('../lib/roster');
const { wrap } = require('../lib/handler');

const router = express.Router();

const VALID_ROLES = ['helper', 'student'];
const VALID_BASE_ROLES = ['admin', 'helper', 'student'];

router.get(
  '/users',
  authMiddleware,
  requireRole('admin'),
  wrap(async (req, res) => {
    const users = await db.query(
      'SELECT id, full_name, base_role, phone, created_at FROM users ORDER BY full_name'
    );
    res.json({ users });
  })
);

router.post(
  '/users',
  authMiddleware,
  requireRole('admin'),
  wrap(async (req, res) => {
    const full_name = String(req.body.full_name || '').trim();
    if (!full_name) return res.status(400).json({ error: 'Full name is required.' });
    const base_role = VALID_BASE_ROLES.includes(req.body.base_role) ? req.body.base_role : 'student';
    const r = await db.run(
      'INSERT INTO users (full_name, base_role, phone, status, created_at) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [full_name, base_role, String(req.body.phone || '').trim() || null, 'online', now()]
    );
    res.json({ user: { id: r.id, full_name, base_role, phone: String(req.body.phone || '').trim() || null } });
  })
);

router.delete(
  '/users/:id',
  authMiddleware,
  requireRole('admin'),
  wrap(async (req, res) => {
    const userId = Number(req.params.id);
    if (userId === req.user.id) return res.status(400).json({ error: 'You cannot delete your own account.' });
    await db.run('DELETE FROM users WHERE id = $1', [userId]);
    res.json({ ok: true });
  })
);

router.get(
  '/:date',
  authMiddleware,
  requireRole('admin'),
  wrap(async (req, res) => {
    const date = req.params.date;
    const roster = await db.query(
      `SELECT d.id, d.date, d.role_for_day, d.user_id, d.created_at,
              u.full_name, u.phone, u.base_role, c.username
       FROM daily_rosters d
       JOIN users u ON u.id = d.user_id
       LEFT JOIN credentials c ON c.user_id = d.user_id AND c.scope = 'day' AND c.date = d.date
       WHERE d.date = $1
       ORDER BY d.role_for_day, u.full_name`,
      [date]
    );
    res.json({ date, roster });
  })
);

router.post(
  '/',
  authMiddleware,
  requireRole('admin'),
  wrap(async (req, res) => {
    const date = String(req.body.date || '').trim();
    const roleForDay = req.body.roleForDay;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: 'A valid date is required.' });
    if (!VALID_ROLES.includes(roleForDay)) return res.status(400).json({ error: 'Role must be helper or student.' });

    let userId = Number(req.body.userId);
    if (!userId) {
      const full_name = String(req.body.fullName || '').trim();
      if (!full_name) return res.status(400).json({ error: 'Full name is required.' });
      const base_role = VALID_BASE_ROLES.includes(req.body.baseRole) ? req.body.baseRole : 'student';
      const r = await db.run(
        'INSERT INTO users (full_name, base_role, phone, status, created_at) VALUES ($1, $2, $3, $4, $5) RETURNING id',
        [full_name, base_role, String(req.body.phone || '').trim() || null, 'online', now()]
      );
      userId = r.id;
    }

    const existingRoster = await db.get('SELECT id FROM daily_rosters WHERE date = $1 AND user_id = $2', [
      date,
      userId,
    ]);
    if (existingRoster) {
      await db.run('UPDATE daily_rosters SET role_for_day = $1 WHERE id = $2', [roleForDay, existingRoster.id]);
    } else {
      await db.run('INSERT INTO daily_rosters (date, user_id, role_for_day, created_at) VALUES ($1, $2, $3, $4)', [
        date,
        userId,
        roleForDay,
        now(),
      ]);
    }

    const user = await db.get('SELECT full_name FROM users WHERE id = $1', [userId]);
    let username = String(req.body.username || '').trim();
    if (username) {
      const taken = await db.get('SELECT id FROM credentials WHERE username = $1', [username]);
      if (taken) return res.status(409).json({ error: 'That username is already taken.' });
    } else {
      username = await uniqueUsername(user.full_name);
    }

    const password = req.body.password || randomPassword();
    const hash = bcrypt.hashSync(password, 10);
    const cred = await db.get('SELECT id FROM credentials WHERE user_id = $1 AND scope = $2 AND date = $3', [
      userId,
      'day',
      date,
    ]);
    if (cred) {
      await db.run('UPDATE credentials SET username = $1, password_hash = $2 WHERE id = $3', [
        username,
        hash,
        cred.id,
      ]);
    } else {
      await db.run(
        'INSERT INTO credentials (user_id, username, password_hash, scope, date, created_at) VALUES ($1, $2, $3, $4, $5, $6)',
        [userId, username, hash, 'day', date, now()]
      );
    }

    res.json({ ok: true, date, roleForDay, userId, username, password });
  })
);

router.post(
  '/:id/regenerate-password',
  authMiddleware,
  requireRole('admin'),
  wrap(async (req, res) => {
    const row = await db.get('SELECT * FROM daily_rosters WHERE id = $1', [Number(req.params.id)]);
    if (!row) return res.status(404).json({ error: 'Roster entry not found.' });
    const password = randomPassword();
    await db.run(
      `UPDATE credentials SET password_hash = $1 WHERE user_id = $2 AND scope = 'day' AND date = $3`,
      [bcrypt.hashSync(password, 10), row.user_id, row.date]
    );
    res.json({ ok: true, password });
  })
);

router.delete(
  '/:id',
  authMiddleware,
  requireRole('admin'),
  wrap(async (req, res) => {
    const row = await db.get('SELECT * FROM daily_rosters WHERE id = $1', [Number(req.params.id)]);
    if (!row) return res.status(404).json({ error: 'Roster entry not found.' });
    await db.run('DELETE FROM daily_rosters WHERE id = $1', [row.id]);
    await db.run(`DELETE FROM credentials WHERE user_id = $1 AND scope = 'day' AND date = $2`, [
      row.user_id,
      row.date,
    ]);
    res.json({ ok: true });
  })
);

module.exports = router;
