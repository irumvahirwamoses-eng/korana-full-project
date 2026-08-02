const express = require('express');
const db = require('../db/db');
const { authMiddleware, requireRole } = require('../lib/auth');
const { now } = require('../lib/helpers');
const { wrap } = require('../lib/handler');

const router = express.Router();

const STAGES = ['setup', 'database', 'backend', 'frontend', 'testing', 'review'];

router.get(
  '/stages',
  authMiddleware,
  (req, res) => {
    res.json({ stages: STAGES });
  }
);

router.get(
  '/mine',
  authMiddleware,
  wrap(async (req, res) => {
    const progress = await db.query('SELECT * FROM progress WHERE user_id = $1', [req.user.id]);
    res.json({ progress });
  })
);

router.put(
  '/mine',
  authMiddleware,
  wrap(async (req, res) => {
    const stageKey = String(req.body.stage_key || '');
    if (!STAGES.includes(stageKey)) return res.status(400).json({ error: 'Invalid stage.' });
    const note = String(req.body.note || '').trim();

    const existing = await db.get('SELECT id FROM progress WHERE user_id = $1 AND stage_key = $2', [
      req.user.id,
      stageKey,
    ]);
    if (existing) {
      await db.run('UPDATE progress SET note = $1, updated_at = $2 WHERE id = $3', [note, now(), existing.id]);
    } else {
      await db.run(
        'INSERT INTO progress (user_id, stage_key, note, updated_at) VALUES ($1, $2, $3, $4)',
        [req.user.id, stageKey, note, now()]
      );
    }
    const row = await db.get('SELECT * FROM progress WHERE user_id = $1 AND stage_key = $2', [
      req.user.id,
      stageKey,
    ]);
    res.json({ progress: row });
  })
);

router.get(
  '/all',
  authMiddleware,
  requireRole('admin', 'helper'),
  wrap(async (req, res) => {
    const progress = await db.query(
      `SELECT p.*, u.full_name FROM progress p JOIN users u ON u.id = p.user_id ORDER BY u.full_name, p.stage_key`
    );
    res.json({ progress });
  })
);

module.exports = router;
