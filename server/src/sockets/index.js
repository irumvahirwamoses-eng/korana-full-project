const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const config = require('../config');
const db = require('../db/db');
const { resolveUser } = require('../lib/auth');
const { setIO } = require('../lib/io');
const messages = require('../lib/messages');
const online = new Map(); // userId -> Set(socketId)

function broadcastPresence(io) {
  io.emit('presence:update', { online: [...online.keys()] });
}

function initSocket(server) {
  const io = new Server(server, {
    cors: { origin: true, credentials: true },
  });
  setIO(io);

  io.use(async (socket, next) => {
    const token = socket.handshake.auth && socket.handshake.auth.token;
    if (!token) return next(new Error('unauthorized'));
    try {
      const payload = jwt.verify(token, config.jwtSecret);
      const user = await resolveUser(payload.uid);
      if (!user) return next(new Error('unauthorized'));
      socket.user = user;
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', async (socket) => {
    const user = socket.user;

    if (!online.has(user.id)) online.set(user.id, new Set());
    online.get(user.id).add(socket.id);

    if (user.effectiveRole === 'helper' || user.effectiveRole === 'admin') socket.join('helpers');

    const global = await db.get('SELECT id FROM rooms WHERE type = $1', ['global']);
    if (global) socket.join('room:' + global.id);

    const helpRooms = await db.query('SELECT room_id FROM room_members WHERE user_id = $1', [user.id]);
    for (const r of helpRooms) socket.join('room:' + r.room_id);

    socket.emit('presence:init', { online: [...online.keys()] });
    broadcastPresence(io);

    socket.on('status:update', async ({ status } = {}) => {
      if (['online', 'in_lab', 'outside'].includes(status)) {
        await db.run('UPDATE users SET status = $1 WHERE id = $2', [status, user.id]);
        user.status = status;
        io.emit('presence:user', { userId: user.id, status, online: true });
      }
    });

    socket.on('chat:send', async ({ roomId, kind, body } = {}, ack) => {
      try {
        const room = await db.get('SELECT * FROM rooms WHERE id = $1', [Number(roomId)]);
        if (!room) {
          if (ack) ack({ error: 'Room not found.' });
          return;
        }
        if (room.type !== 'global') {
          const member = await db.get('SELECT id FROM room_members WHERE room_id = $1 AND user_id = $2', [
            room.id,
            user.id,
          ]);
          if (!member) {
            if (ack) ack({ error: 'You are not a member of this room.' });
            return;
          }
        }
        const safeKind = kind === 'code' ? 'code' : 'text';
        const text = String(body || '').trim();
        if (!text) {
          if (ack) ack({ error: 'Message is empty.' });
          return;
        }
        const message = await messages.create({
          roomId: room.id,
          senderId: user.id,
          kind: safeKind,
          body: text,
        });
        io.to('room:' + room.id).emit('chat:message', message);
        if (ack) ack({ message });
      } catch (err) {
        console.error(err);
        if (ack) ack({ error: 'Server error.' });
      }
    });

    socket.on('chat:read', async ({ roomId } = {}, ack) => {
      try {
        const room = await db.get('SELECT * FROM rooms WHERE id = $1', [Number(roomId)]);
        if (!room) return;
        const latest = await messages.latestMessageId(room.id);
        await messages.markRoomRead(room.id, user.id, latest);
        socket.to('room:' + room.id).emit('chat:seen', { roomId: room.id, userId: user.id, lastReadId: latest });
        if (ack) ack({ ok: true });
      } catch (err) {
        console.error(err);
        if (ack) ack({ error: 'Server error.' });
      }
    });

    socket.on('panic', () => {
      io.to('helpers').emit('panic', {
        fromId: user.id,
        fromName: user.full_name,
        at: Date.now(),
      });
    });

    socket.on('disconnect', () => {
      const set = online.get(user.id);
      if (set) {
        set.delete(socket.id);
        if (set.size === 0) online.delete(user.id);
      }
      broadcastPresence(io);
    });
  });

  return io;
}

module.exports = { initSocket };
