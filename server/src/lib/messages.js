const db = require('../db/db');
const { now } = require('./helpers');

const MESSAGE_SELECT = `
  SELECT m.id, m.room_id, m.kind, m.body, m.file_id, m.created_at,
         m.reply_to_id, m.edited_at, m.deleted_at,
         u.id AS sender_id, u.full_name AS sender_name, u.base_role AS sender_role,
         f.original_name AS file_name, f.size_bytes AS file_size,
         rp.sender_id AS reply_sender_id, rp.kind AS reply_kind,
         rp.body AS reply_body, rp.file_id AS reply_file_id,
         rp.edited_at AS reply_edited_at, rp.deleted_at AS reply_deleted_at,
         rpf.original_name AS reply_file_name
  FROM messages m
  LEFT JOIN users u ON u.id = m.sender_id
  LEFT JOIN files f ON f.id = m.file_id
  LEFT JOIN messages rp ON rp.id = m.reply_to_id
  LEFT JOIN files rpf ON rpf.id = rp.file_id
`;

function shape(row) {
  if (!row) return null;
  const reply =
    row.reply_to_id != null
      ? {
          id: row.reply_to_id,
          kind: row.reply_kind,
          sender_id: row.reply_sender_id,
          body: row.reply_body,
          file_id: row.reply_file_id,
          edited_at: row.reply_edited_at ? Number(row.reply_edited_at) : null,
          deleted_at: row.reply_deleted_at ? Number(row.reply_deleted_at) : null,
          file_name: row.reply_file_name || null,
        }
      : null;
  return {
    id: row.id,
    room_id: row.room_id,
    kind: row.kind,
    body: row.body,
    file_id: row.file_id,
    file_name: row.file_name,
    file_size: row.file_size ? Number(row.file_size) : 0,
    created_at: Number(row.created_at),
    sender_id: row.sender_id,
    sender_name: row.sender_name,
    sender_role: row.sender_role,
    reply_to_id: row.reply_to_id != null ? row.reply_to_id : null,
    reply,
    edited_at: row.edited_at ? Number(row.edited_at) : null,
    deleted_at: row.deleted_at ? Number(row.deleted_at) : null,
  };
}

async function getMessage(id) {
  return shape(await db.get(`${MESSAGE_SELECT} WHERE m.id = $1`, [id]));
}

async function create({ roomId, senderId, kind, body, fileId, replyToId }) {
  const r = await db.run(
    'INSERT INTO messages (room_id, sender_id, kind, body, file_id, reply_to_id, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id',
    [roomId, senderId, kind, body, fileId || null, replyToId || null, now()]
  );
  return getMessage(r.id);
}

async function editMessage({ id, body }) {
  await db.run('UPDATE messages SET body = $1, edited_at = $2 WHERE id = $3', [String(body || '').trim(), now(), id]);
  return getMessage(id);
}

async function deleteMessage(id) {
  await db.run('UPDATE messages SET deleted_at = $1 WHERE id = $2', [now(), id]);
  return getMessage(id);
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

module.exports = { getMessage, create, editMessage, deleteMessage, latestMessageId, markRoomRead, roomReaders, MESSAGE_SELECT, shape };