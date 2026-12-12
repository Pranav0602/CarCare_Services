const { withNativewind } = require('nativewind/metro');
const { getDefaultConfig } = require('@expo/metro-config');

const config = withNativewind(getDefaultConfig(__dirname));

const nativewindResolveRequest = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  // react-native-css (NativeWind) rewrites `react-native` -> `react-native-css/components`,
  // whose shim drops non-component exports like `AssetRegistry`. Keep real `react-native`
  // for expo-asset so `AssetRegistry.getAssetByID` resolves.
  if (moduleName === 'react-native' && context.originModulePath.includes('expo-asset')) {
    return context.resolveRequest(context, moduleName, platform);
  }

  return nativewindResolveRequest(context, moduleName, platform);
};

module.exports = config;
