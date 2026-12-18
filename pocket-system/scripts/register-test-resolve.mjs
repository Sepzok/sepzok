// Each node:test file runs in a fresh process. Avoid a second JS thread per
// file on Node versions that support synchronous module hooks.
import * as modules from 'node:module'

if (typeof modules.registerHooks === 'function') {
  modules.enableCompileCache()
  const { resolve, load, transpileTsx } = await import('./ts-resolve-hook.mjs')
  const { cachedTranspiler } = await import('./lib/test-tsx-cache.mjs')
  const require = modules.createRequire(import.meta.url)
  const cache = modules.getCompileCacheDir()
  const compile = cache
    ? cachedTranspiler(cache + '/sepzok-tsx', require('typescript/package.json').version, transpileTsx)
    : transpileTsx
  modules.registerHooks({
    resolve(specifier, context, nextResolve) {
      // The original ESM loader does not intercept CommonJS require().
      if (context.conditions.includes('require')) return nextResolve(specifier, context)
      return resolve(specifier, context, nextResolve)
    },
    load(url, context, nextLoad) {
      return load(url, context, nextLoad, compile)
    },
  })
} else {
  await import('./register-ts-resolve.mjs')
}
