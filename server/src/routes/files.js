const express = require('express');
const fs = require('fs');
const multer = require('multer');
const config = require('../config');
const db = require('../db/db');
const storage = require('../storage');
const { authMiddleware } = require('../lib/auth');
const { now } = require('../lib/helpers');
const { getMessage } = require('../lib/messages');
const { getIO } = require('../lib/io');
const { wrap } = require('../lib/handler');

const router = express.Router();
const upload = multer({ dest: config.tempDir, limits: { fileSize: config.maxUploadBytes } });

router.post(
  '/',
  authMiddleware,
  upload.single('file'),
  wrap(async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No file was uploaded.' });

    const roomId = Number(req.body.roomId) || null;
    if (roomId) {
      const room = await db.get('SELECT * FROM rooms WHERE id = $1', [roomId]);
      if (!room) return res.status(404).json({ error: 'Room not found.' });
      if (room.type !== 'global') {
        const member = await db.get('SELECT id FROM room_members WHERE room_id = $1 AND user_id = $2', [
          roomId,
          req.user.id,
        ]);
        if (!member) return res.status(403).json({ error: 'You are not a member of this room.' });
      }
    }

    const buf = fs.readFileSync(req.file.path);
    const saved = await storage.save(buf, req.file.originalname, req.file.mimetype);
    fs.unlinkSync(req.file.path);

    const f = await db.run(
      'INSERT INTO files (storage_key, original_name, size_bytes, mime, uploaded_by, room_id, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id',
      [saved.key, req.file.originalname, req.file.size, req.file.mimetype, req.user.id, roomId, now()]
    );

    const fileRow = await db.get(
      'SELECT id, original_name, size_bytes, mime, created_at FROM files WHERE id = $1',
      [f.id]
    );

    // kind is 'file', 'voice' (or anything else for a media message)
    const messageKind = String(req.body.kind || 'file');
    const replyToId = req.body.replyToId ? Number(req.body.replyToId) : null;

    let message = null;
    if (roomId) {
      message = await getMessage(
        (
          await db.run(
            'INSERT INTO messages (room_id, sender_id, kind, body, file_id, reply_to_id, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id',
            [roomId, req.user.id, messageKind, JSON.stringify({ fileId: fileRow.id }), fileRow.id, replyToId, now()]
          )
        ).id
      );
      const io = getIO();
      if (io) io.to('room:' + roomId).emit('chat:message', message);
    }

    res.json({ file: fileRow, message });
  })
);

router.get(
  '/:id/download',
  authMiddleware,
  wrap(async (req, res) => {
    const f = await db.get('SELECT * FROM files WHERE id = $1', [Number(req.params.id)]);
    if (!f) return res.status(404).json({ error: 'File not found.' });
    const url = await storage.getDownloadUrl(f.storage_key);
    res.json({ url, name: f.original_name });
  })
);

module.exports = router;
