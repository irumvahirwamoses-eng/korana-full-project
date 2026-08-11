const express = require('express');
const http = require('http');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const config = require('./config');
const storage = require('./storage');
const { migrate } = require('./db/db');
const { initSocket } = require('./sockets');

const authRoutes = require('./routes/auth');
const usersRoutes = require('./routes/users');
const announcementsRoutes = require('./routes/announcements');
const roomsRoutes = require('./routes/rooms');
const filesRoutes = require('./routes/files');
const projectsRoutes = require('./routes/projects');
const helpRoutes = require('./routes/help');
const rosterRoutes = require('./routes/roster');
const progressRoutes = require('./routes/progress');
const aiRoutes = require('./routes/ai');
const workspaceRoutes = require('./routes/workspace');

async function main() {
  await migrate();

  fs.mkdirSync(config.uploadsDir, { recursive: true });
  fs.mkdirSync(config.tempDir, { recursive: true });

  const app = express();
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: '2mb' }));
  app.use('/uploads', express.static(config.uploadsDir));

  app.use('/api/auth', authRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/announcements', announcementsRoutes);
  app.use('/api/rooms', roomsRoutes);
  app.use('/api/files', filesRoutes);
  app.use('/api/projects', projectsRoutes);
  app.use('/api/help', helpRoutes);
  app.use('/api/roster', rosterRoutes);
  app.use('/api/progress', progressRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api/workspace', workspaceRoutes);

  app.get('/api/health', (req, res) => {
    res.json({
      ok: true,
      name: 'korana',
      db: config.databaseUrl ? 'pg' : 'sqlite',
      storage: config.s3.enabled ? 's3' : 'local',
    });
  });

  app.get('/api/health/storage', async (req, res) => {
    const out = {
      s3Enabled: config.s3.enabled,
      endpoint: config.s3.endpoint,
      bucket: config.s3.bucket,
      region: config.s3.region,
      uploadsDir: config.uploadsDir,
      tempDir: config.tempDir,
    };
    try {
      const buf = Buffer.from('korana-storage-self-test');
      const saved = await storage.save(buf, 'self-test.txt', 'text/plain');
      out.writeOk = true;
      try {
        const url = await storage.getDownloadUrl(saved.key);
        out.readOk = true;
        out.url = url;
      } catch (e) {
        out.readOk = false;
        out.readError = String((e && e.message) || e).slice(0, 300);
      }
      try {
        await storage.remove(saved.key);
        out.removeOk = true;
      } catch (e) {
        out.removeOk = false;
        out.removeError = String((e && e.message) || e).slice(0, 300);
      }
    } catch (e) {
      out.writeOk = false;
      out.writeError = String((e && e.message) || e).slice(0, 500);
    }
    res.json(out);
  });

  const dist = path.join(config.root, 'client', 'dist');
  if (fs.existsSync(path.join(dist, 'index.html'))) {
    app.use(express.static(dist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
      res.sendFile(path.join(dist, 'index.html'));
    });
  }

  app.use((req, res) => {
    res.status(404).json({ error: 'Not found.' });
  });

  app.use((err, req, res, next) => {
    if (err && err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'File is too large.' });
    }
    if (err && err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Invalid JSON body.' });
    }
    console.error(err);
    const detail =
      err && err.message
        ? String(err.message).slice(0, 500)
        : 'Unknown error';
    res.status(500).json({ error: 'Server error.', detail });
  });

  const server = http.createServer(app);
  initSocket(server);

  server.listen(config.port, () => {
    const mode = config.databaseUrl ? 'Postgres (Neon)' : 'SQLite (local)';
    const storage = config.s3.enabled ? 'S3 (Backblaze B2)' : 'local disk';
    console.log(`[korana] Server running on http://localhost:${config.port}`);
    console.log(`[korana] Database: ${mode}  |  File storage: ${storage}`);
  });
}

main().catch((err) => {
  console.error('[korana] Failed to start:', err);
  process.exit(1);
});
