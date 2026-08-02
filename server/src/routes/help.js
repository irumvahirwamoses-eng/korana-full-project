const express = require('express');
const db = require('../db/db');
const { authMiddleware, requireRole } = require('../lib/auth');
const { now } = require('../lib/helpers');
const { getIO, emitToUser } = require('../lib/io');
const { wrap } = require('../lib/handler');

const router = express.Router();

const REQUEST_SELECT = `
  SELECT hr.id, hr.topic, hr.detail, hr.status, hr.requester_id, hr.claimed_by,
         hr.room_id, hr.created_at, hr.claimed_at, hr.closed_at,
         u.full_name AS requester_name, c.full_name AS claimed_by_name
  FROM help_requests hr
  LEFT JOIN users u ON u.id = hr.requester_id
  LEFT JOIN users c ON c.id = hr.claimed_by
`;

function orderSql() {
  return ` ORDER BY CASE hr.status WHEN 'open' THEN 0 WHEN 'claimed' THEN 1 ELSE 2 END, hr.id DESC LIMIT 100`;
}

router.get(
  '/requests',
  authMiddleware,
  wrap(async (req, res) => {
    const isManager = req.user.effectiveRole === 'admin' || req.user.effectiveRole === 'helper';
    let requests;
    if (isManager) {
      requests = await db.query(`${REQUEST_SELECT} WHERE 1=1${orderSql()}`);
    } else {
      requests = await db.query(
        `${REQUEST_SELECT} WHERE hr.requester_id = $1${orderSql()}`,
        [req.user.id]
      );
    }
    res.json({ requests });
  })
);

router.post(
  '/requests',
  authMiddleware,
  requireRole('admin', 'helper', 'student'),
  wrap(async (req, res) => {
    const topic = String(req.body.topic || '').trim();
    if (!topic) return res.status(400).json({ error: 'A topic is required.' });
    const r = await db.run(
      'INSERT INTO help_requests (requester_id, topic, detail, status, created_at) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [req.user.id, topic, String(req.body.detail || '').trim(), 'open', now()]
    );
    const row = await db.get(`${REQUEST_SELECT} WHERE hr.id = $1`, [r.id]);
    const io = getIO();
    if (io) io.to('helpers').emit('help:new', row);
    res.json({ request: row });
  })
);

router.post(
  '/requests/:id/claim',
  authMiddleware,
  requireRole('admin', 'helper'),
  wrap(async (req, res) => {
    const hr = await db.get('SELECT * FROM help_requests WHERE id = $1', [Number(req.params.id)]);
    if (!hr) return res.status(404).json({ error: 'Request not found.' });
    if (hr.status !== 'open') return res.status(409).json({ error: 'This request is already handled.' });

    const room = await db.run(
      'INSERT INTO rooms (type, name, help_request_id, created_at) VALUES ($1, $2, $3, $4) RETURNING id',
      ['help', 'Help: ' + hr.topic, hr.id, now()]
    );
    await db.run('INSERT INTO room_members (room_id, user_id, created_at) VALUES ($1, $2, $3)', [
      room.id,
      hr.requester_id,
      now(),
    ]);
    await db.run('INSERT INTO room_members (room_id, user_id, created_at) VALUES ($1, $2, $3)', [
      room.id,
      req.user.id,
      now(),
    ]);
    await db.run(
      'UPDATE help_requests SET status = $1, claimed_by = $2, room_id = $3, claimed_at = $4 WHERE id = $5',
      ['claimed', req.user.id, room.id, now(), hr.id]
    );

    const row = await db.get(`${REQUEST_SELECT} WHERE hr.id = $1`, [hr.id]);
    const io = getIO();
    if (io) {
      io.to('helpers').emit('help:updated', row);
      emitToUser(hr.requester_id, 'help:updated', row);
    }
    res.json({ request: row, roomId: room.id });
  })
);

router.post(
  '/requests/:id/close',
  authMiddleware,
  wrap(async (req, res) => {
    const hr = await db.get('SELECT * FROM help_requests WHERE id = $1', [Number(req.params.id)]);
    if (!hr) return res.status(404).json({ error: 'Request not found.' });

    const isRequester = hr.requester_id === req.user.id;
    const isManager = req.user.effectiveRole === 'admin' || req.user.effectiveRole === 'helper';
    if (!isRequester && !isManager) return res.status(403).json({ error: 'Forbidden.' });

    await db.run('UPDATE help_requests SET status = $1, closed_at = $2 WHERE id = $3', [
      'closed',
      now(),
      hr.id,
    ]);
    const row = await db.get(`${REQUEST_SELECT} WHERE hr.id = $1`, [hr.id]);
    const io = getIO();
    if (io) {
      io.to('helpers').emit('help:updated', row);
      if (!isManager) emitToUser(hr.claimed_by, 'help:updated', row);
      else emitToUser(hr.requester_id, 'help:updated', row);
    }
    res.json({ request: row });
  })
);

router.delete(
  '/requests/:id',
  authMiddleware,
  wrap(async (req, res) => {
    const hr = await db.get('SELECT * FROM help_requests WHERE id = $1', [Number(req.params.id)]);
    if (!hr) return res.status(404).json({ error: 'Request not found.' });
    const isManager = req.user.effectiveRole === 'admin';
    if (!isManager && hr.requester_id !== req.user.id) return res.status(403).json({ error: 'Forbidden.' });
    if (hr.status !== 'open') return res.status(409).json({ error: 'Only open requests can be cancelled.' });

    await db.run('DELETE FROM help_requests WHERE id = $1', [hr.id]);
    const io = getIO();
    if (io) io.to('helpers').emit('help:removed', hr.id);
    res.json({ ok: true });
  })
);

module.exports = router;
