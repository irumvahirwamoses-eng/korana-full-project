const db = require('../db/db');
const { now } = require('./helpers');

const MESSAGE_SELECT = `
  SELECT m.id, m.room_id, m.kind, m.body, m.file_id, m.created_at,
         u.id AS sender_id, u.full_name AS sender_name, u.base_role AS sender_role,
         f.original_name AS file_name, f.size_bytes AS file_size
  FROM messages m
  LEFT JOIN users u ON u.id = m.sender_id
  LEFT JOIN files f ON f.id = m.file_id
`;

async function getMessage(id) {
  return db.get(`${MESSAGE_SELECT} WHERE m.id = $1`, [id]);
}

async function create({ roomId, senderId, kind, body, fileId }) {
  const r = await db.run(
    'INSERT INTO messages (room_id, sender_id, kind, body, file_id, created_at) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
    [roomId, senderId, kind, body, fileId || null, now()]
  );
  return getMessage(r.id);
}

async function latestMessageId(roomId) {
  const row = await db.get('SELECT COALESCE(MAX(id), 0) AS max_id FROM messages WHERE room_id = $1', [roomId]);
  return Number(row ? row.max_id : 0);
}

async function markRoomRead(roomId, userId, upToId) {
  if (!roomId || !userId) return;
  const upTo = Number(upToId) || 0;
  if (upTo <= 0) return;
  const existing = await db.get('SELECT last_read_id FROM room_reads WHERE room_id = $1 AND user_id = $2', [
    roomId,
    userId,
  ]);
  if (existing && Number(existing.last_read_id || 0) >= upTo) return;
  await db.run(
    `INSERT INTO room_reads (room_id, user_id, last_read_id, updated_at) VALUES ($1, $2, $3, $4)
     ON CONFLICT (room_id, user_id) DO UPDATE SET last_read_id = $3, updated_at = $4`,
    [roomId, userId, upTo, now()]
  );
}

async function roomReaders(roomId) {
  const rows = await db.query(
    `SELECT rr.user_id, rr.last_read_id, u.full_name, u.base_role
     FROM room_reads rr
     LEFT JOIN users u ON u.id = rr.user_id
     WHERE rr.room_id = $1`,
    [roomId]
  );
  return rows.map((r) => ({
    user_id: r.user_id,
    last_read_id: Number(r.last_read_id || 0),
    full_name: r.full_name || '',
    base_role: r.base_role || 'student',
  }));
}

module.exports = { getMessage, create, latestMessageId, markRoomRead, roomReaders };
