const express = require('express');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const AdmZip = require('adm-zip');
const config = require('../config');
const { resolveUser } = require('../lib/auth');
const { now } = require('../lib/helpers');

const router = express.Router();

const upload = multer({ dest: config.tempDir, limits: { fileSize: config.maxUploadBytes } });

// Auth middleware: token via Authorization header OR ?token= (for iframe previews).
function authMw(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || req.query.token;
  if (!token) return res.status(401).json({ error: 'Unauthorized.' });
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    resolveUser(payload.uid).then((user) => {
      if (!user) return res.status(401).json({ error: 'Unauthorized.' });
      req.user = user;
      next();
    });
  } catch {
    res.status(401).json({ error: 'Unauthorized.' });
  }
}

const NAME_RE = /^[a-zA-Z0-9._\-\s]{1,80}$/;

function sanitizeName(name) {
  return typeof name === 'string' && NAME_RE.test(name) && !name.includes('..') ? name.trim() : null;
}

function workspaceRoot(userId) {
  return path.join(config.root, 'server', 'data', 'workspaces', String(userId));
}

// Returns a normalized relative path (posix, no leading slash) or null if it escapes.
function safeRel(p) {
  const parts = String(p || '').split('/').filter(Boolean);
  if (parts.some((part) => part === '..' || part.includes('\\') || part.includes(':'))) return null;
  return parts.join('/');
}

function absPath(root, name, rel) {
  const base = path.resolve(root, name);
  const abs = path.resolve(base, rel);
  if (abs !== base && !abs.startsWith(base + path.sep)) return null;
  return abs;
}

const MAX_FILE_BYTES = 5 * 1024 * 1024;

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.ico', '.bmp']);
const MIME = {
  '.html': 'text/html',
  '.htm': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.json': 'application/json',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.csv': 'text/csv',
  '.xml': 'application/xml',
  '.svg': 'image/svg+xml',
};

function listTree(base, relBase = '') {
  const out = [];
  const entries = fs.readdirSync(base, { withFileTypes: true });
  entries.sort((a, b) => {
    if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  for (const e of entries) {
    const rel = relBase ? relBase + '/' + e.name : e.name;
    if (e.isDirectory()) {
      out.push({ name: e.name, path: rel, type: 'folder' });
      out.push(...listTree(path.join(base, e.name), rel));
    } else {
      let size = 0;
      try {
        size = fs.statSync(path.join(base, e.name)).size;
      } catch {
        /* ignore */
      }
      out.push({ name: e.name, path: rel, type: 'file', size });
    }
  }
  return out;
}

// ---------------------- Workspaces CRUD ----------------------

router.get('/', authMw, (req, res) => {
  const root = workspaceRoot(req.user.id);
  if (!fs.existsSync(root)) return res.json({ workspaces: [] });
  const workspaces = fs
    .readdirSync(root)
    .filter((n) => sanitizeName(n))
    .map((n) => {
      const base = path.join(root, n);
      let fileCount = 0;
      let updated = 0;
      try {
        fileCount = listTree(base).filter((f) => f.type === 'file').length;
        updated = Math.round(fs.statSync(base).mtimeMs || 0);
      } catch {
        /* ignore */
      }
      return { name: n, updated_at: updated, file_count: fileCount };
    })
    .sort((a, b) => b.updated_at - a.updated_at);
  res.json({ workspaces });
});

router.post('/', authMw, (req, res) => {
  const name = sanitizeName(req.body.name);
  if (!name) return res.status(400).json({ error: 'Invalid workspace name.' });
  const root = workspaceRoot(req.user.id);
  const base = path.resolve(root, name);
  if (fs.existsSync(base)) return res.status(409).json({ error: 'A workspace with that name already exists.' });
  fs.mkdirSync(base, { recursive: true });
  res.json({ ok: true, name });
});

router.delete('/:name', authMw, (req, res) => {
  const name = sanitizeName(req.params.name);
  if (!name) return res.status(400).json({ error: 'Invalid name.' });
  const root = workspaceRoot(req.user.id);
  const base = path.resolve(root, name);
  if (!base.startsWith(path.resolve(root))) return res.status(400).json({ error: 'Invalid name.' });
  if (!fs.existsSync(base)) return res.status(404).json({ error: 'Workspace not found.' });
  fs.rmSync(base, { recursive: true, force: true });
  res.json({ ok: true });
});

// Import a whole folder at once (client zips it client-side, uploads the .zip).
// merge=false → replaces the workspace content with the uploaded files.
router.post('/:name/import', authMw, upload.single('file'), (req, res) => {
  const name = sanitizeName(req.params.name);
  if (!name) return res.status(400).json({ error: 'Invalid name.' });
  if (!req.file) return res.status(400).json({ error: 'No zip file provided.' });
  const root = workspaceRoot(req.user.id);
  const base = path.resolve(root, name);
  if (!base.startsWith(path.resolve(root))) return res.status(400).json({ error: 'Invalid name.' });
  const merge = req.body.merge === 'true' || req.body.merge === '1';
  if (!merge && fs.existsSync(base)) fs.rmSync(base, { recursive: true, force: true });
  fs.mkdirSync(base, { recursive: true });

  try {
    const zip = new AdmZip(req.file.path);
    const entries = zip.getEntries();
    for (const entry of entries) {
      if (entry.isDirectory) continue;
      const rel = safeRel(entry.entryName.replace(/\\/g, '/'));
      if (!rel) continue;
      const abs = absPath(base, '', rel);
      if (!abs) continue;
      if (merge && fs.existsSync(abs)) continue;
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, entry.getData());
    }
  } catch (e) {
    return res.status(400).json({ error: 'Invalid zip file.' });
  } finally {
    try {
      fs.unlinkSync(req.file.path);
    } catch {
      /* ignore */
    }
  }
  res.json({ ok: true, name, merge });
});

// ------------------------ File Ops ------------------------

router.get('/:name/tree', authMw, (req, res) => {
  const name = sanitizeName(req.params.name);
  const root = workspaceRoot(req.user.id);
  const base = name && path.resolve(root, name);
  if (!base || !fs.existsSync(base)) return res.status(404).json({ error: 'Workspace not found.' });
  res.json({ files: listTree(base) });
});

router.get('/:name/details', authMw, (req, res) => {
  const name = sanitizeName(req.params.name);
  const root = workspaceRoot(req.user.id);
  const base = name && path.resolve(root, name);
  if (!base || !fs.existsSync(base)) return res.status(404).json({ error: 'Workspace not found.' });
  const fileCount = listTree(base).filter((f) => f.type === 'file').length;
  res.json({ name, file_count: fileCount, updated_at: Math.round(fs.statSync(base).mtimeMs || now()) });
});

router.get('/:name/file', authMw, (req, res) => {
  const name = sanitizeName(req.params.name);
  if (!name) return res.status(400).json({ error: 'Invalid name.' });
  const rel = safeRel(req.query.path);
  if (!rel) return res.status(400).json({ error: 'Invalid path.' });
  const root = workspaceRoot(req.user.id);
  const abs = absPath(root, name, rel);
  if (!abs || !fs.existsSync(abs)) return res.status(404).json({ error: 'File not found.' });
  const st = fs.statSync(abs);
  if (!st.isFile()) return res.status(400).json({ error: 'Not a file.' });
  if (st.size > MAX_FILE_BYTES) return res.status(413).json({ error: 'File is too large to open.' });
  const data = fs.readFileSync(abs);
  const isImage = IMAGE_EXT.has(path.extname(abs).toLowerCase());
  const mime = isImage ? (MIME[path.extname(abs).toLowerCase()] || 'image/png') : 'text/plain';
  res.json({
    path: rel,
    size: st.size,
    mime,
    isImage,
    content: isImage ? data.toString('base64') : data.toString('utf8'),
  });
});

// save (PUT) and create (POST) write a file; folders are created implicitly.
function writeFile(req, res) {
  const name = sanitizeName(req.params.name);
  const rel = safeRel(req.body.path);
  const kind = req.body.kind;
  const root = workspaceRoot(req.user.id);
  const abs = name && rel && absPath(root, name, rel);
  if (!abs || !abs.startsWith(path.resolve(root, name))) return res.status(400).json({ error: 'Invalid path.' });
  if (kind === 'folder') {
    fs.mkdirSync(abs, { recursive: true });
    return res.json({ ok: true, path: rel, kind: 'folder' });
  }
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  const content = typeof req.body.content === 'string' ? req.body.content : '';
  fs.writeFileSync(abs, content, 'utf8');
  res.json({ ok: true, path: rel, kind: 'file' });
}

router.put('/:name/file', authMw, writeFile);
router.post('/:name/file', authMw, writeFile);

router.post('/:name/delete', authMw, (req, res) => {
  const name = sanitizeName(req.params.name);
  if (!name) return res.status(400).json({ error: 'Invalid name.' });
  const rel = safeRel(req.body.path);
  if (!rel) return res.status(400).json({ error: 'Invalid path.' });
  const root = workspaceRoot(req.user.id);
  const abs = absPath(root, name, rel);
  if (!abs || !abs.startsWith(path.resolve(root, name))) return res.status(400).json({ error: 'Invalid path.' });
  if (!fs.existsSync(abs)) return res.status(404).json({ error: 'Not found.' });
  fs.rmSync(abs, { recursive: true, force: true });
  res.json({ ok: true });
});

// ------------------------ Preview ------------------------

function previewIndex(req, res) {
  const name = sanitizeName(req.params.name);
  const root = workspaceRoot(req.user.id);
  const base = name && path.resolve(root, name);
  if (!base || !fs.existsSync(base)) return res.status(404).json({ error: 'Workspace not found.' });
  let target = path.join(base, 'index.html');
  if (!fs.existsSync(target)) {
    const all = listTree(base).filter((f) => f.type === 'file' && /\.html?$/i.test(f.name));
    if (all.length === 0) return res.status(404).json({ error: 'Create an index.html file to preview.' });
    target = path.join(base, all[0].path.split('/').join(path.sep));
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  fs.createReadStream(target).pipe(res);
}

// GET /preview/:name/*  — serves any file inside the workspace for the iframe
router.get('/preview/:name/*', authMw, (req, res) => {
  const name = sanitizeName(req.params.name);
  if (!name) return res.status(400).json({ error: 'Invalid name.' });
  const rel = safeRel(req.params[0]);
  const root = workspaceRoot(req.user.id);
  const base = path.resolve(root, name);
  const abs = rel ? absPath(root, name, rel) : base;
  if (!abs || (abs !== base && !abs.startsWith(base + path.sep))) return res.status(400).json({ error: 'Bad path.' });
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) return res.status(404).json({ error: 'Not found.' });
  const ext = path.extname(abs).toLowerCase();
  res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
  res.setHeader('Cache-Control', 'no-store');
  fs.createReadStream(abs).pipe(res);
});

// GET /preview/:name — shows index.html (or first html file)
router.get('/preview/:name', authMw, previewIndex);
router.get('/preview/:name/', authMw, previewIndex);

module.exports = router;