const config = require('../config');

const storage = config.s3.enabled ? require('./s3') : require('./local');

module.exports = storage;
