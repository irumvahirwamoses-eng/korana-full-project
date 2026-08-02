const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('../config');

function makeKey(originalName) {
  const ext = path.extname(originalName || '').slice(0, 12);
  return crypto.randomBytes(16).toString('hex') + ext;
}

function save(buffer, originalName, mime) {
  fs.mkdirSync(config.uploadsDir, { recursive: true });
  const key = makeKey(originalName);
  fs.writeFileSync(path.join(config.uploadsDir, key), buffer);
  return { key, url: '/uploads/' + key };
}

async function getDownloadUrl(key) {
  return '/uploads/' + key;
}

async function remove(key) {
  try {
    fs.unlinkSync(path.join(config.uploadsDir, key));
  } catch {
    /* ignore */
  }
}

module.exports = { save, getDownloadUrl, remove };
