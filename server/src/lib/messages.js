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

module.exports = { getMessage, create };
