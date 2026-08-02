const jwt = require('jsonwebtoken');
const config = require('../config');
const db = require('../db/db');
const { todayStr } = require('./helpers');

function signToken(userId) {
  return jwt.sign({ uid: userId }, config.jwtSecret, { expiresIn: '20h' });
}

async function resolveUser(userId) {
  const u = await db.get('SELECT * FROM users WHERE id = $1', [userId]);
  if (!u) return null;
  let effectiveRole = u.base_role;
  if (u.base_role !== 'admin') {
    const roster = await db.get(
      'SELECT role_for_day FROM daily_rosters WHERE user_id = $1 AND date = $2',
      [u.id, todayStr()]
    );
    if (roster) effectiveRole = roster.role_for_day;
  }
  return {
    id: u.id,
    full_name: u.full_name,
    base_role: u.base_role,
    effectiveRole,
    phone: u.phone,
    status: u.status,
  };
}

async function authMiddleware(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const user = await resolveUser(payload.uid);
    if (!user) return res.status(401).json({ error: 'Unauthorized' });
    req.user = user;
    req.token = token;
    next();
  } catch {
    res.status(401).json({ error: 'Unauthorized' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    if (!roles.includes(req.user.effectiveRole)) return res.status(403).json({ error: 'Forbidden' });
    next();
  };
}

module.exports = { signToken, resolveUser, authMiddleware, requireRole };
