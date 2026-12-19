// Metro is Expo's bundler. The asset plugin keeps exported paths free of characters a host
// might redirect.
const { createHash } = require('node:crypto')
const path = require('node:path')
const { getDefaultConfig } = require('expo/metro-config')

const config = getDefaultConfig(__dirname)
config.transformer.assetPlugins.push(require.resolve('./tools/asset-paths.js'))

// Inline requires: a module runs when a screen first uses it, not when the bundle starts, so
// opening one screen does not pay for the others. Code that must run at page load belongs in a
// module the navigator reaches on its first render, as the service worker registration in
// ui/pwa.ts.
const defaults = config.transformer.getTransformOptions
config.transformer.getTransformOptions = async (...args) => {
  const options = await defaults(...args)
  return { ...options, transform: { ...options.transform, inlineRequires: true } }
}

// Client web bundles load non-English locales lazily through dynamic import chunks; static
// rendering on Node keeps all locales synchronous so every language's Home exports whole.
const contentDir = path.join(__dirname, 'src', 'content')
const localesInitialClient = path.join(contentDir, 'generated', 'locales-initial.client.ts')
const defaultResolveRequest = config.resolver.resolveRequest
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const env = context.customResolverOptions?.environment
  const isServer = env === 'node' || env === 'react-server'
  if (
    platform === 'web'
    && !isServer
    && (moduleName === './generated/locales-initial' || moduleName === './locales-initial')
    && context.originModulePath.startsWith(contentDir)
  ) {
    return { type: 'sourceFile', filePath: localesInitialClient }
  }
  return defaultResolveRequest
    ? defaultResolveRequest(context, moduleName, platform)
    : context.resolveRequest(context, moduleName, platform)
}

// Module ids. Expo's default numbers modules in the order they are first reached, and an export
// builds the page's bundle and its static-rendering bundle at once on one counter, so the same
// sources could give a different bundle, and a new service-worker version would then update every
// installed app for nothing. Hashing the path prefix into the high byte keeps modules from the
// same package or feature adjacent in id order, recovering Brotli/Gzip locality while staying
// completely independent of traversal order. Two paths that collide stop the build.
const moduleGroup = (name) => {
  const parts = name.split('/')
  if (parts[0] === 'node_modules') {
    return parts[1]?.startsWith('@') ? parts.slice(0, 3).join('/') : parts.slice(0, 2).join('/')
  }
  if (parts[0] === 'src') {
    return parts[1] === 'features' ? parts.slice(0, 3).join('/') : parts.slice(0, 2).join('/')
  }
  return parts.slice(0, 2).join('/')
}

config.serializer.createModuleIdFactory = () => {
  const ids = new Map()
  const names = new Map()
  return (modulePath) => {
    if (!ids.has(modulePath)) {
      // A virtual module, or an optional dependency that did not resolve, comes by name.
      const name = path.isAbsolute(modulePath)
        ? path.relative(__dirname, modulePath).replaceAll(path.sep, '/')
        : modulePath
      const group = createHash('sha256').update(moduleGroup(name)).digest()[0]
      const leaf = createHash('sha256').update(name).digest().readUInt32BE(0) & 0x00ffffff
      const id = ((group << 24) | leaf) >>> 0
      if (names.has(id)) throw new Error(`${names.get(id)} and ${name} hash to module id ${id}`)
      names.set(id, name)
      ids.set(modulePath, id)
    }
    return ids.get(modulePath)
  }
}

module.exports = config
