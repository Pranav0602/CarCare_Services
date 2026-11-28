const { withNativewind } = require('nativewind/metro');
const { getDefaultConfig } = require('@expo/metro-config');

const config = getDefaultConfig(__dirname);

module.exports = withNativewind(config);
