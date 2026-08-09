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
  region: config.s3.region,
  endpoint: config.s3.endpoint,
  forcePathStyle: true,
  credentials: {
    accessKeyId: config.s3.accessKeyId,
    secretAccessKey: config.s3.secretAccessKey,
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
      Bucket: config.s3.bucket,
      Key: key,
      Body: buffer,
      ContentType: mime || 'application/octet-stream',
    })
  );
  return { key };
}

async function getDownloadUrl(key) {
  return getSignedUrl(client, new GetObjectCommand({ Bucket: config.s3.bucket, Key: key }), {
    expiresIn: 600,
  });
}

async function remove(key) {
  try {
    await client.send(new DeleteObjectCommand({ Bucket: config.s3.bucket, Key: key }));
  } catch {
    /* ignore */
  }
}

module.exports = { save, getDownloadUrl, remove };
