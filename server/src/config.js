require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });

const path = require('path');
const root = path.join(__dirname, '../..');

function int(value, fallback) {
  const n = parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

module.exports = {
  root,
  port: int(process.env.PORT, 4000),
  databaseUrl: process.env.DATABASE_URL || '',
  dbPath: path.join(__dirname, '../data/korana.sqlite'),
  uploadsDir: path.join(root, 'uploads'),
  tempDir: path.join(root, '.tmp'),
  adminUsername: (process.env.ADMIN_USERNAME || 'admin').trim(),
  adminPassword: process.env.ADMIN_PASSWORD || 'admin123',
  jwtSecret: process.env.SESSION_SECRET || 'korana-dev-secret',
  tzOffsetHours: int(process.env.APP_TZ_OFFSET, 2),
  maxUploadBytes: int(process.env.MAX_UPLOAD_MB, 300) * 1024 * 1024,
  ai: {
    enabled: !!(process.env.GEMINI_API_KEY),
    apiKey: process.env.GEMINI_API_KEY || '',
    model: process.env.GEMINI_MODEL || 'gemini-3.5-flash',
  },
  s3: {
    enabled: !!(process.env.S3_ENDPOINT && process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY && process.env.S3_BUCKET),
    endpoint: process.env.S3_ENDPOINT || '',
    region: process.env.S3_REGION || 'us-east-1',
    accessKeyId: process.env.S3_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || '',
    bucket: process.env.S3_BUCKET || '',
  },
};
