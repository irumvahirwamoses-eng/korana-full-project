const express = require('express');
const db = require('../db/db');
const { authMiddleware } = require('../lib/auth');
const { wrap } = require('../lib/handler');
const { latestMessageId, markRoomRead, roomReaders } = require('../lib/messages');

const router = express.Router();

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
    res.json({ rooms });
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
      `SELECT m.id, m.room_id, m.kind, m.body, m.file_id, m.created_at,
              u.id AS sender_id, u.full_name AS sender_name, u.base_role AS sender_role,
              f.original_name AS file_name, f.size_bytes AS file_size
       FROM messages m
       LEFT JOIN users u ON u.id = m.sender_id
       LEFT JOIN files f ON f.id = m.file_id
       WHERE m.room_id = $1 AND ($2 = 0 OR m.id < $2)
       ORDER BY m.id DESC LIMIT $3`,
      [roomId, before, limit]
    );

    const latest = await latestMessageId(roomId);
    await markRoomRead(roomId, req.user.id, latest);
    const readers = await roomReaders(roomId);

    res.json({ messages: rows.reverse(), readers });
  })
);

module.exports = router;
