const db = require('../db/db');
const { stripName } = require('./helpers');

async function uniqueUsername(base) {
  const clean = stripName(base) || 'user';
  const prefix = clean.slice(0, 8);
  for (let i = 0; i < 500; i++) {
    const suffix = i === 0 ? '' : String(i).padStart(2, '0');
    const candidate = prefix + suffix;
    const existing = await db.get('SELECT id FROM credentials WHERE username = $1', [candidate]);
    if (!existing) return candidate;
  }
  return `${prefix}${Date.now().toString().slice(-4)}`;
}

module.exports = { uniqueUsername };
