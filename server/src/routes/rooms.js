const express = require('express');
const db = require('../db/db');
const { authMiddleware } = require('../lib/auth');
const { wrap } = require('../lib/handler');
const { latestMessageId, markRoomRead, roomReaders, MESSAGE_SELECT, shape } = require('../lib/messages');
const { getIO } = require('../lib/io');
const { now } = require('../lib/helpers');

const router = express.Router();

function joinUserRooms(userId) {
  const io = getIO();
  if (!io) return;
  const rooms = io.sockets.sockets;
  for (const s of rooms.values()) {
    if (s.user && String(s.user.id) === String(userId)) {
      joinMemberships(io, s).catch(() => {});
    }
  }
}

async function joinMemberships(io, socket) {
  const rows = await db.query('SELECT room_id FROM room_members WHERE user_id = $1', [socket.user.id]);
  for (const r of rows) socket.join('room:' + r.room_id);
}

async function findOrCreateDm(userId, peerId) {
  const peer = await db.get('SELECT id FROM users WHERE id = $1', [Number(peerId)]);
  if (!peer) return { error: 'User not found.' };
  if (Number(peerId) === Number(userId)) return { error: 'You cannot open a room with yourself.' };

  const existing = await db.get(
    `SELECT r.id FROM rooms r
     JOIN room_members m1 ON m1.room_id = r.id AND m1.user_id = $1
     JOIN room_members m2 ON m2.room_id = r.id AND m2.user_id = $2
     WHERE r.type = 'dm'
     LIMIT 1`,
    [userId, Number(peerId)]
  );
  if (existing) return { room: existing };

  const r = await db.run('INSERT INTO rooms (type, created_at) VALUES ($1, $2) RETURNING id', ['dm', now()]);
  await db.run('INSERT INTO room_members (room_id, user_id, created_at) VALUES ($1, $2, $3)', [r.id, userId, now()]);
  await db.run('INSERT INTO room_members (room_id, user_id, created_at) VALUES ($1, $2, $3)', [r.id, Number(peerId), now()]);
  joinUserRooms(userId);
  joinUserRooms(Number(peerId));
  return { room: { id: r.id } };
}

function peerName(roomDmRow, userId) {
  if (!roomDmRow) return null;
  return roomDmRow.peer_name || 'Direct message';
}

router.get(
  '/',
  authMiddleware,
  wrap(async (req, res) => {
    const global = await db.get('SELECT id, type, name, created_at FROM rooms WHERE type = $1', ['global']);
    const rooms = global
      ? [{ id: global.id, type: global.type, name: global.name, help_status: null, peer_name: null }]
      : [];

    const helpRooms = await db.query(
      `SELECT r.id, r.type, r.name, r.created_at,
              hr.id AS help_request_id, hr.status AS help_status, hr.topic AS help_topic,
              COALESCE(NULLIF(hr.topic, ''), r.name) AS help_label,
              peer.id AS peer_id, peer.full_name AS peer_name
       FROM rooms r
       JOIN help_requests hr ON hr.id = r.help_request_id
       JOIN room_members rm ON rm.room_id = r.id
       LEFT JOIN users peer ON peer.id = (CASE WHEN hr.requester_id <> $1 THEN hr.requester_id ELSE hr.claimed_by END)
       WHERE r.type = 'help' AND rm.user_id = $1 AND hr.status <> 'closed'
       ORDER BY r.id DESC`,
      [req.user.id]
    );
    rooms.push(
      ...helpRooms.map((r) => ({
        id: r.id,
        type: r.type,
        name: r.help_label,
        help_status: r.help_status,
        peer_name: r.peer_name,
      }))
    );

    const dmRooms = await db.query(
      `SELECT r.id, r.type, r.created_at,
              peer.id AS peer_id, peer.full_name AS peer_name, peer.base_role AS peer_role, peer.status AS peer_status
       FROM rooms r
       JOIN room_members rm ON rm.room_id = r.id
       JOIN room_members pm ON pm.room_id = r.id AND pm.user_id <> $1
       LEFT JOIN users peer ON peer.id = pm.user_id
       WHERE r.type = 'dm' AND rm.user_id = $1
       ORDER BY r.id DESC`,
      [req.user.id]
    );
    rooms.push(
      ...dmRooms.map((d) => ({
        id: d.id,
        type: d.type,
        name: d.peer_name,
        peer_name: d.peer_name,
        peer_id: d.peer_id,
        peer_status: d.peer_status,
      }))
    );

    res.json({ rooms, direct: true });
  })
);

router.post(
  '/dm',
  authMiddleware,
  wrap(async (req, res) => {
    const { userId } = req.body || {};
    const result = await findOrCreateDm(req.user.id, userId);
    if (result.error) return res.status(400).json({ error: result.error });

    const room = await db.get('SELECT id, type FROM rooms WHERE id = $1', [result.room.id]);
    const peer = await db.get('SELECT id, full_name, base_role, status FROM users WHERE id = $1', [Number(req.body.userId)]);
    res.json({ room: { id: room.id, type: room.type, name: peer.full_name, peer_name: peer.full_name, peer_id: peer.id } });
  })
);

router.get(
  '/:id/messages',
  authMiddleware,
  wrap(async (req, res) => {
    const roomId = Number(req.params.id);
    const room = await db.get('SELECT * FROM rooms WHERE id = $1', [roomId]);
    if (!room) return res.status(404).json({ error: 'Room not found.' });

    if (room.type !== 'global') {
      const member = await db.get('SELECT id FROM room_members WHERE room_id = $1 AND user_id = $2', [
        roomId,
        req.user.id,
      ]);
      if (!member) return res.status(403).json({ error: 'You are not a member of this room.' });
    }

    const limit = Math.min(Number(req.query.limit) || 60, 300);
    const before = Number(req.query.before) || 0;

    const rows = await db.query(
      `${MESSAGE_SELECT} WHERE m.room_id = $1 AND ($2 = 0 OR m.id < $2) ORDER BY m.id DESC LIMIT $3`,
      [roomId, before, limit]
    );

    const latest = await latestMessageId(roomId);
    await markRoomRead(roomId, req.user.id, latest);
    const readers = await roomReaders(roomId);

    res.json({ messages: rows.reverse().map(shape), readers });
  })
);

module.exports = router;