const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// Keep bundling reliable on machines with limited memory during native release builds.
config.maxWorkers = 1;

module.exports = config;
