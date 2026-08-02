const path = require('path');
const crypto = require('crypto');
const {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const config = require('../config');

const client = new S3Client({
  region: 'auto',
  endpoint: `https://${config.r2.accountId}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: config.r2.accessKeyId,
    secretAccessKey: config.r2.secretAccessKey,
  },
});

function makeKey(originalName) {
  const ext = path.extname(originalName || '').slice(0, 12);
  return crypto.randomBytes(16).toString('hex') + ext;
}

async function save(buffer, originalName, mime) {
  const key = makeKey(originalName);
  await client.send(
    new PutObjectCommand({
      Bucket: config.r2.bucket,
      Key: key,
      Body: buffer,
      ContentType: mime || 'application/octet-stream',
    })
  );
  return { key };
}

async function getDownloadUrl(key) {
  return getSignedUrl(client, new GetObjectCommand({ Bucket: config.r2.bucket, Key: key }), {
    expiresIn: 600,
  });
}

async function remove(key) {
  try {
    await client.send(new DeleteObjectCommand({ Bucket: config.r2.bucket, Key: key }));
  } catch {
    /* ignore */
  }
}

module.exports = { save, getDownloadUrl, remove };
