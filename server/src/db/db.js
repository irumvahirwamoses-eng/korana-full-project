const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const config = require('../config');

let driver = 'sqlite';
let pool = null;
let sqlite = null;

if (config.databaseUrl) {
  driver = 'pg';
  const { Pool } = require('pg');
  pool = new Pool({
    connectionString: config.databaseUrl,
    ssl: { rejectUnauthorized: false },
  });
} else {
  fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
  const { DatabaseSync } = require('node:sqlite');
  sqlite = new DatabaseSync(config.dbPath);
  sqlite.exec('PRAGMA journal_mode = WAL;');
  sqlite.exec('PRAGMA foreign_keys = ON;');
}

function toSql(text) {
  if (driver !== 'sqlite') return text;
  const seen = new Map();
  let counter = 0;
  return text.replace(/\$(\d+)/g, (_, n) => {
    if (!seen.has(n)) seen.set(n, ++counter);
    return '?' + seen.get(n);
  });
}

async function query(text, params = []) {
  if (driver === 'pg') {
    const res = await pool.query(text, params);
    return res.rows;
  }
  return sqlite.prepare(toSql(text)).all(...params);
}

async function get(text, params = []) {
  const rows = await query(text, params);
  return rows[0] || null;
}

async function run(text, params = []) {
  if (driver === 'pg') {
    const res = await pool.query(text, params);
    return { id: res.rows[0] ? res.rows[0].id : null, changes: res.rowCount || 0 };
  }
  const info = sqlite.prepare(toSql(text)).run(...params);
  return { id: Number(info.lastInsertRowid), changes: Number(info.changes) };
}

async function columnExists(table, column) {
  if (driver === 'pg') {
    const rows = await query(
      'SELECT 1 FROM information_schema.columns WHERE table_name = $1 AND column_name = $2',
      [table, column]
    );
    return rows.length > 0;
  }
  return sqlite
    .prepare(`PRAGMA table_info(${table})`)
    .all()
    .some((c) => c.name === column);
}

async function addColumnIfMissing(table, column, def) {
  if (await columnExists(table, column)) return;
  if (driver === 'pg') {
    await pool.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${def}`);
  } else {
    sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${def}`);
  }
  console.log(`[korana] migrated: added ${table}.${column}`);
}

async function migrate() {
  const schemaFile = driver === 'pg' ? 'schema.pg.sql' : 'schema.sqlite.sql';
  const sql = fs.readFileSync(path.join(__dirname, schemaFile), 'utf8');
  if (driver === 'pg') {
    await pool.query(sql);
  } else {
    sqlite.exec(sql);
  }

  // ---------------------------------------------------------------
  // Incremental migrations for databases created before these
  // features existed. CREATE TABLE IF NOT EXISTS cannot add columns,
  // so we ALTER existing tables explicitly here.
  // ---------------------------------------------------------------
  await addColumnIfMissing('messages', 'reply_to_id', 'INTEGER');
  await addColumnIfMissing('messages', 'edited_at', 'INTEGER');
  await addColumnIfMissing('messages', 'deleted_at', 'INTEGER');

  // Rooms CHECK constraint already allows 'dm' in fresh schemas. For
  // older databases the constraint restricted type, which would reject
  // DM rooms — detect and relax it by rebuilding the table.
  if (driver === 'pg') {
    const chk = await query(
      `SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint
       WHERE conrelid = 'rooms'::regclass AND contype = 'c'`
    );
    if (chk.some((r) => r.def && !r.def.includes("'dm'"))) {
      await pool.query("ALTER TABLE rooms DROP CONSTRAINT rooms_type_check");
      await pool.query(
        "ALTER TABLE rooms ADD CONSTRAINT rooms_type_check CHECK (type IN ('global','help','dm'))"
      );
      console.log('[korana] migrated: rooms.type now allows dm');
    }
  } else {
    const roomsDdl = (
      await get("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'rooms'")
    )?.sql;
if (roomsDdl && !roomsDdl.includes('dm')) {
      sqlite.exec('PRAGMA foreign_keys = OFF;');
      sqlite.exec('BEGIN;');
      sqlite.exec(
        `CREATE TABLE rooms_new (
           id INTEGER PRIMARY KEY AUTOINCREMENT,
           type TEXT NOT NULL CHECK (type IN ('global','help','dm')),
           name TEXT,
           help_request_id INTEGER,
           created_at INTEGER NOT NULL
         );
         INSERT INTO rooms_new (id, type, name, help_request_id, created_at)
           SELECT id, type, name, help_request_id, created_at FROM rooms;
         DROP TABLE rooms;
         ALTER TABLE rooms_new RENAME TO rooms;`
      );
      sqlite.exec('COMMIT;');
      sqlite.exec('PRAGMA foreign_keys = ON;');
      console.log('[korana] migrated: rooms.type now allows dm');
    }
  }

  await ensureGlobalRoom();
  await ensureAdmin();
}

async function ensureGlobalRoom() {
  const room = await get('SELECT id FROM rooms WHERE type = $1 LIMIT 1', ['global']);
  if (!room) {
    await run('INSERT INTO rooms (type, name, created_at) VALUES ($1, $2, $3)', ['global', 'Class Room', Date.now()]);
  }
}

async function ensureAdmin() {
  const existing = await get('SELECT id FROM users WHERE base_role = $1 LIMIT 1', ['admin']);
  if (existing) return;
  const ts = Date.now();
  const user = await run(
    'INSERT INTO users (full_name, base_role, phone, status, created_at) VALUES ($1, $2, $3, $4, $5) RETURNING id',
    ['Administrator', 'admin', null, 'online', ts]
  );
  const hash = bcrypt.hashSync(config.adminPassword, 10);
  await run(
    'INSERT INTO credentials (user_id, username, password_hash, scope, date, created_at) VALUES ($1, $2, $3, $4, $5, $6)',
    [user.id, config.adminUsername, hash, 'permanent', null, ts]
  );
  if (driver === 'sqlite') {
    console.log(`[korana] Seeded admin account -> username: "${config.adminUsername}"  password: "${config.adminPassword}"`);
  }
}

async function closeDb() {
  if (driver === 'pg') await pool.end();
  else sqlite.close();
}

module.exports = { query, get, run, migrate, closeDb, driver };
