const config = require('../config');

const storage = config.r2.enabled ? require('./r2') : require('./local');

module.exports = storage;
