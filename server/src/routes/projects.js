const express = require('express');
const fs = require('fs');
const multer = require('multer');
const config = require('../config');
const db = require('../db/db');
const storage = require('../storage');
const { authMiddleware, requireRole } = require('../lib/auth');
const { now } = require('../lib/helpers');
const { getIO } = require('../lib/io');
const { wrap } = require('../lib/handler');

const router = express.Router();
const upload = multer({ dest: config.tempDir, limits: { fileSize: config.maxUploadBytes } });

const PROJECT_SELECT = `
  SELECT p.id, p.title, p.description, p.category, p.download_count, p.created_at,
         f.original_name, f.size_bytes, u.id AS uploaded_by, u.full_name AS uploaded_by_name
  FROM projects p
  JOIN files f ON f.id = p.file_id
  LEFT JOIN users u ON u.id = p.uploaded_by
`;

router.get(
  '/',
  authMiddleware,
  wrap(async (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const category = String(req.query.category || '').trim();

    let sql = PROJECT_SELECT;
    const params = [];
    const conds = [];

    if (q) {
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
      conds.push(
        `(LOWER(p.title) LIKE $${params.length - 2} OR LOWER(p.description) LIKE $${params.length - 1} OR LOWER(p.category) LIKE $${params.length})`
      );
    }
    if (category) {
      params.push(category);
      conds.push(`p.category = $${params.length}`);
    }
    if (conds.length) sql += ' WHERE ' + conds.join(' AND ');
    sql += ' ORDER BY p.id DESC';

    const projects = await db.query(sql, params);
    const categories = await db.query(
      `SELECT DISTINCT category FROM projects WHERE category IS NOT NULL AND category <> '' ORDER BY category`
    );
    res.json({
      projects,
      categories: categories.map((c) => c.category),
    });
  })
);

router.post(
  '/',
  authMiddleware,
  requireRole('admin', 'helper'),
  upload.single('file'),
  wrap(async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No file was uploaded.' });

    const title = String(req.body.title || '').trim();
    if (!title) return res.status(400).json({ error: 'Title is required.' });

    const buf = fs.readFileSync(req.file.path);
    const saved = await storage.save(buf, req.file.originalname, req.file.mimetype);
    fs.unlinkSync(req.file.path);

    const f = await db.run(
      'INSERT INTO files (storage_key, original_name, size_bytes, mime, uploaded_by, room_id, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id',
      [saved.key, req.file.originalname, req.file.size, req.file.mimetype, req.user.id, null, now()]
    );
    const p = await db.run(
      'INSERT INTO projects (title, description, category, file_id, uploaded_by, download_count, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id',
      [title, String(req.body.description || '').trim(), String(req.body.category || '').trim(), f.id, req.user.id, 0, now()]
    );

    const project = await db.get(`${PROJECT_SELECT} WHERE p.id = $1`, [p.id]);
    const io = getIO();
    if (io) io.emit('project:uploaded', project);
    res.json({ project });
  })
);

router.get(
  '/:id/download',
  authMiddleware,
  wrap(async (req, res) => {
    const p = await db.get(
      'SELECT p.id, p.title, f.storage_key, f.original_name FROM projects p JOIN files f ON f.id = p.file_id WHERE p.id = $1',
      [Number(req.params.id)]
    );
    if (!p) return res.status(404).json({ error: 'Project not found.' });
    await db.run('UPDATE projects SET download_count = download_count + 1 WHERE id = $1', [p.id]);
    const url = await storage.getDownloadUrl(p.storage_key);
    res.json({ url, name: p.original_name });
  })
);

router.delete(
  '/:id',
  authMiddleware,
  wrap(async (req, res) => {
    const p = await db.get('SELECT * FROM projects WHERE id = $1', [Number(req.params.id)]);
    if (!p) return res.status(404).json({ error: 'Project not found.' });

    const isManager = req.user.effectiveRole === 'admin' || req.user.effectiveRole === 'helper';
    if (!isManager && p.uploaded_by !== req.user.id) {
      return res.status(403).json({ error: 'You cannot delete this project.' });
    }

    const f = await db.get('SELECT * FROM files WHERE id = $1', [p.file_id]);
    await db.run('DELETE FROM projects WHERE id = $1', [p.id]);
    if (f) {
      await storage.remove(f.storage_key);
      await db.run('DELETE FROM files WHERE id = $1', [f.id]);
    }
    res.json({ ok: true });
  })
);

module.exports = router;
