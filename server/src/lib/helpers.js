const crypto = require('crypto');
const config = require('../config');

function now() {
  return Date.now();
}

function todayStr() {
  const off = Number(config.tzOffsetHours || 0) * 3600 * 1000;
  return new Date(Date.now() + off).toISOString().slice(0, 10);
}

function uid(bytes = 16) {
  return crypto.randomBytes(bytes).toString('hex');
}

function randomPassword(len = 8) {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const buf = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) out += chars[buf[i] % chars.length];
  return out;
}

function stripName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 10);
}

function jsonDate(value) {
  if (!value) return null;
  return new Date(value).toISOString();
}

module.exports = { now, todayStr, uid, randomPassword, stripName, jsonDate };
