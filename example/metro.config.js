const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '..');

const config = getDefaultConfig(projectRoot);

// Watch the root workspace so source code in ../src can be imported
config.watchFolders = [workspaceRoot];

// Prefer example/node_modules first, falling back to root node_modules for library dependencies
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];

// Block duplicate React / React Native / TenTap / WebView singletons from root devDependencies
const rootNodeModulesEscaped = path
  .resolve(workspaceRoot, 'node_modules')
  .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  .replace(/\\\\/g, '[/\\\\]');

const duplicateSingletonBlockRegex = new RegExp(
  `^${rootNodeModulesEscaped}[/\\\\](?:react|react-dom|react-native|react-native-web|react-native-webview|@10play)[/\\\\].*`
);

// npm installs "rn-lekha": "file:.." as a Windows junction inside
// example/node_modules that points back at the workspace root. Metro watches
// the workspace root, so this link creates a recursive tree that makes the
// file crawler/watcher hang. Resolution already maps rn-lekha to ../src below.
const rnLekhaLinkPath = path.resolve(projectRoot, 'node_modules', 'rn-lekha');
const rnLekhaLinkRegex = new RegExp(
  `^${rnLekhaLinkPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\/g, '[/\\\\]')}(?:[/\\\\].*)?$`
);

const existingBlockList = config.resolver.blockList;
const normalizedExistingBlockList = Array.isArray(existingBlockList)
  ? existingBlockList
  : existingBlockList
  ? [existingBlockList]
  : [];

config.resolver.blockList = [
  ...normalizedExistingBlockList,
  duplicateSingletonBlockRegex,
  rnLekhaLinkRegex,
];

// Force single instance of core libraries
config.resolver.extraNodeModules = {
  'rn-lekha': path.resolve(workspaceRoot, 'src'),
  '@10play/tentap-editor': path.resolve(projectRoot, 'node_modules/@10play/tentap-editor'),
  react: path.resolve(projectRoot, 'node_modules/react'),
  'react-native': path.resolve(projectRoot, 'node_modules/react-native'),
  'react-native-webview': path.resolve(projectRoot, 'node_modules/react-native-webview'),
};

// Web alias for WebView support inside rn-lekha
const originalResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && moduleName === 'react-native-webview') {
    return {
      filePath: require.resolve('@10play/react-native-web-webview'),
      type: 'sourceFile',
    };
  }
  if (originalResolveRequest) {
    return originalResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
