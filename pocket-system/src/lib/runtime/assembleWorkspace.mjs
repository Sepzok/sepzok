/**
 * Workspace HTML assembly shared by phone preview and 投到大屏.
 * Guest pages embed the functions via toString(). The shelf host is read from
 * globalThis and baked into that copy by getAssembleWorkspaceJs.
 * Hosted kit URLs must stay aligned with src/lib/assetKits/hosted.ts.
 */
import { ASSET_KIT_HOST_BASE } from '../cloud/pocketPackHost.ts'

const SHELF_HOST = ASSET_KIT_HOST_BASE
globalThis.__SEPZOK_SHELF_HOST__ = SHELF_HOST

export const HOSTED_ASSET_KIT_HOST_BASE = SHELF_HOST

export const HOSTED_ASSET_KIT_WORKSPACE = {
  'textures-core': 'lib/starterAssets.js',
  'textures-hi': 'lib/starterAssetsHi.js',
  'sfx-core': 'lib/sfxAssets.js',
  'sfx-hi': 'lib/sfxAssetsHi.js',
  'character-kit': 'lib/characterKit.js',
  'bgm-kit': 'lib/bgmKit.js',
  'ui-kit': 'lib/uiKit.js',
  'vfx-kit': 'lib/vfxKit.js',
  'props-kit': 'lib/propsKit.js',
  'sprites-2d': 'lib/sprites2d.js',
  'actor2d-core': 'lib/actor2dCore.js',
  'enemy-kit': 'lib/enemyKit.js',
  'icon-kit': 'lib/iconKit.js',
  'env-kit': 'lib/envKit.js',
  'portrait-kit': 'lib/portraitKit.js',
  'vo-kit': 'lib/voKit.js',
  'cc0-pbr': 'lib/cc0Pbr.js',
  'cc0-hdri': 'lib/cc0Hdri.js',
  'cc0-pbr-nature': 'lib/cc0PbrNature.js',
  'cc0-pbr-urban': 'lib/cc0PbrUrban.js',
  'cc0-pbr-interior': 'lib/cc0PbrInterior.js',
  'cc0-pbr-scifi': 'lib/cc0PbrScifi.js',
  'cc0-pbr-fantasy': 'lib/cc0PbrFantasy.js',
  'cc0-pbr-horror': 'lib/cc0PbrHorror.js',
  'cc0-pbr-arid': 'lib/cc0PbrArid.js',
  'cc0-pbr-industrial': 'lib/cc0PbrIndustrial.js',
  'cc0-hdri-world': 'lib/cc0HdriWorld.js',
  'p3d-studio': 'lib/p3dStudio.js',
}

export function normalizeWorkspaceAssetPath(src) {
  var p = String(src || '').trim()
  if (p.indexOf('./') === 0) p = p.slice(2)
  if (p.charAt(0) === '/') p = p.slice(1)
  return p
}

export function isAppTestAssetPath(path) {
  var p = normalizeWorkspaceAssetPath(path)
  return p === 'tests' || p.indexOf('tests/') === 0
}

export function stripModuleSyntax(js) {
  return String(js || '')
    .replace(/^\s*import\s+\{[\s\S]*?\}\s*from\s*['"][^'"]+['"]\s*;?\s*$/gm, '')
    .replace(/^\s*import\s.+$/gm, '')
    .replace(/^\s*export\s+default\s+/gm, '')
    .replace(/^\s*export\s+(?:async\s+)?function\s+/gm, 'function ')
    .replace(/^\s*export\s+(?:const|let|var)\s+/gm, 'const ')
    .replace(/^\s*export\s*\{[^}]*\}\s*;?\s*$/gm, '')
}

export function escapeScriptForHtmlEmbed(body) {
  return String(body || '').replace(/<\/script/gi, function (m) {
    return '<\\' + m.slice(1)
  })
}

export function escapeHtmlAttr(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
}

function shelfKitId(path, body) {
  var map = {
    'textures-core': 'lib/starterAssets.js',
    'textures-hi': 'lib/starterAssetsHi.js',
    'sfx-core': 'lib/sfxAssets.js',
    'sfx-hi': 'lib/sfxAssetsHi.js',
    'character-kit': 'lib/characterKit.js',
    'bgm-kit': 'lib/bgmKit.js',
    'ui-kit': 'lib/uiKit.js',
    'vfx-kit': 'lib/vfxKit.js',
    'props-kit': 'lib/propsKit.js',
    'sprites-2d': 'lib/sprites2d.js',
    'actor2d-core': 'lib/actor2dCore.js',
    'enemy-kit': 'lib/enemyKit.js',
    'icon-kit': 'lib/iconKit.js',
    'env-kit': 'lib/envKit.js',
    'portrait-kit': 'lib/portraitKit.js',
    'vo-kit': 'lib/voKit.js',
    'cc0-pbr': 'lib/cc0Pbr.js',
    'cc0-hdri': 'lib/cc0Hdri.js',
    'cc0-pbr-nature': 'lib/cc0PbrNature.js',
    'cc0-pbr-urban': 'lib/cc0PbrUrban.js',
    'cc0-pbr-interior': 'lib/cc0PbrInterior.js',
    'cc0-pbr-scifi': 'lib/cc0PbrScifi.js',
    'cc0-pbr-fantasy': 'lib/cc0PbrFantasy.js',
    'cc0-pbr-horror': 'lib/cc0PbrHorror.js',
    'cc0-pbr-arid': 'lib/cc0PbrArid.js',
    'cc0-pbr-industrial': 'lib/cc0PbrIndustrial.js',
    'cc0-hdri-world': 'lib/cc0HdriWorld.js',
    'p3d-studio': 'lib/p3dStudio.js',
  }
  var norm = normalizeWorkspaceAssetPath(path)
  var ids = Object.keys(map)
  for (var i = 0; i < ids.length; i++) {
    if (map[ids[i]] !== norm) continue
    var symbols = {"textures-core":"PocketWebGLAssets","textures-hi":"PocketWebGLAssetsHi","sfx-core":"PocketWebGLSfx","sfx-hi":"PocketWebGLSfxHi","character-kit":"PocketWebGLCharacter","bgm-kit":"PocketWebGLBgm","ui-kit":"PocketWebGLUi","vfx-kit":"PocketWebGLVfx","props-kit":"PocketWebGLProps","sprites-2d":"PocketWebGLSprites","actor2d-core":"PocketActor2D","enemy-kit":"PocketWebGLEnemy","icon-kit":"PocketWebGLIcons","env-kit":"PocketWebGLEnv","portrait-kit":"PocketWebGLPortrait","vo-kit":"PocketWebGLVo","cc0-pbr":"PocketWebGLCc0Pbr","cc0-hdri":"PocketWebGLCc0Hdri","cc0-pbr-nature":"PocketWebGLCc0PbrNature","cc0-pbr-urban":"PocketWebGLCc0PbrUrban","cc0-pbr-interior":"PocketWebGLCc0PbrInterior","cc0-pbr-scifi":"PocketWebGLCc0PbrScifi","cc0-pbr-fantasy":"PocketWebGLCc0PbrFantasy","cc0-pbr-horror":"PocketWebGLCc0PbrHorror","cc0-pbr-arid":"PocketWebGLCc0PbrArid","cc0-pbr-industrial":"PocketWebGLCc0PbrIndustrial","cc0-hdri-world":"PocketWebGLCc0HdriWorld","p3d-studio":"PocketWebGLP3dStudio"}
    if (body && body.includes('.' + symbols[ids[i]] + ' = {')) return ''
    return ids[i]
  }
  // Older apps can store a stub for a pack no longer offered for creation.
  // Only accept canonical saved paths and ids, never a URL supplied by an app.
  var match = /^\/\* sepzap-asset-kit:id=(cc0|font)-([a-z]+);sha256=(?:[a-f0-9]{64}|unknown);bytes=\d+ \*\/\s*$/.exec(body || '')
  if (match && norm === 'lib/' + match[1] + match[2][0].toUpperCase() + match[2].slice(1) + '.js') {
    return match[1] + '-' + match[2]
  }
  return ''
}

export function hostedScriptSrcForWorkspacePath(path, body) {
  var id = shelfKitId(path, body)
  if (!id) return null
  if (typeof __POCKET_CLOUD_BUILD__ === 'boolean' && !__POCKET_CLOUD_BUILD__) return null
  var host = globalThis.__SEPZOK_SHELF_HOST__ || ''
  if (!host) return null
  return host.replace(/\/$/, '') + '/asset-kits/modules/' + encodeURIComponent(id) + '.js'
}

export function embedWorkspaceScript(path, body) {
  if (shelfKitId(path, body)) {
    var external = hostedScriptSrcForWorkspacePath(path, body)
    if (!external) return ''
    return '<script src="' + escapeHtmlAttr(external) + '"></script>'
  }
  return '<script>\n' + escapeScriptForHtmlEmbed(stripModuleSyntax(body)) + '\n</script>'
}

export function removeAssetTags(html, paths) {
  var out = String(html || '')
  for (var i = 0; i < paths.length; i++) {
    var path = paths[i]
    var variants = [path, './' + path, '/' + path]
    for (var j = 0; j < variants.length; j++) {
      var esc = variants[j].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      out = out.replace(new RegExp('<link\\b[^>]*href=["\']' + esc + '["\'][^>]*>\\s*', 'gi'), '')
      out = out.replace(
        new RegExp('<script\\b[^>]*src=["\']' + esc + '["\'][^>]*>\\s*<\\/script>\\s*', 'gi'),
        '',
      )
    }
  }
  return out
}

/** Absolute / scheme URLs may stay in the compiled document. Relative paths must not. */
export function isRuntimeExternalAssetUrl(src) {
  var p = String(src || '').trim()
  if (!p) return false
  if (/^(?:[a-z]+:)?\/\//i.test(p)) return true
  if (/^[a-z][a-z0-9+.-]*:/i.test(p)) return true
  return false
}

/** Drop query/hash then normalize ./ and leading /. Empty after that is not a file. */
export function normalizeWorkspaceRefPath(src) {
  var p = String(src || '').trim()
  var hash = p.indexOf('#')
  if (hash >= 0) p = p.slice(0, hash)
  var q = p.indexOf('?')
  if (q >= 0) p = p.slice(0, q)
  return normalizeWorkspaceAssetPath(p)
}

function collectAttrUrls(attrs, names) {
  var found = []
  String(attrs || '').replace(
    /(^|[\s/])(src|srcset|poster|href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+))/gi,
    function (_full, _pre, name, dq, sq, uq) {
      var key = String(name || '').toLowerCase()
      if (names.indexOf(key) < 0) return ''
      var val = dq !== undefined && dq !== null ? dq : sq !== undefined && sq !== null ? sq : uq || ''
      if (key === 'srcset') {
        var parts = String(val).split(',')
        var i
        for (i = 0; i < parts.length; i++) {
          var url = parts[i].trim().split(/\s+/)[0] || ''
          if (url) found.push(url)
        }
        return ''
      }
      if (String(val || '').trim()) found.push(val)
      return ''
    },
  )
  return found
}

/**
 * Source HTML only: relative fetches/pages that srcdoc cannot load.
 * missing = script/link would fetch a workspace file that is not in the map.
 * media = relative img/audio/video/source/track fetch (never inlined, even if the file exists).
 * page = <a> / <iframe> relative navigation (never works, even if the file exists).
 */
export function listUnresolvedWorkspaceRefs(html, files) {
  var map = files || {}
  var seen = Object.create(null)
  var out = []
  function add(kind, path) {
    var key = kind + ':' + path
    if (!path || seen[key]) return
    seen[key] = true
    out.push({ kind: kind, path: path })
  }
  function consider(raw, kind) {
    var val = String(raw || '').trim()
    if (!val || val.charAt(0) === '#') return
    if (isRuntimeExternalAssetUrl(val)) return
    var path = normalizeWorkspaceRefPath(val)
    if (!path) return
    if (kind === 'page' || kind === 'media') {
      add(kind, path)
      return
    }
    if (!Object.prototype.hasOwnProperty.call(map, path)) add('missing', path)
  }
  function walk(re, names, kind) {
    var m
    re.lastIndex = 0
    while ((m = re.exec(String(html || '')))) {
      var urls = collectAttrUrls(m[1], names)
      var i
      for (i = 0; i < urls.length; i++) consider(urls[i], kind)
    }
  }
  walk(/<script\b([^>]*)>/gi, ['src'], 'missing')
  walk(/<link\b([^>]*)>/gi, ['href'], 'missing')
  walk(/<(?:img|audio|video|source|track)\b([^>]*)>/gi, ['src', 'srcset', 'poster'], 'media')
  walk(/<a\b([^>]*)>/gi, ['href'], 'page')
  walk(/<iframe\b([^>]*)>/gi, ['src'], 'page')
  return out
}

/**
 * Compile-time: drop leftover relative fetches so srcdoc never requests
 * workspace files from the host origin. Script/link tags with a relative
 * src/href are removed; media / a / iframe keep the element.
 * Helpers stay inside so 投屏 guest toString() embed remains self-contained.
 */
export function stripUnresolvedRelativeAssetTags(html) {
  function attrValueShouldKeep(val, isSrcset) {
    var raw = String(val || '').trim()
    if (!raw) return false
    if (!isSrcset) {
      if (raw.charAt(0) === '#') return true
      return isRuntimeExternalAssetUrl(raw)
    }
    var parts = raw.split(',')
    var i
    for (i = 0; i < parts.length; i++) {
      var url = parts[i].trim().split(/\s+/)[0] || ''
      if (!url || !isRuntimeExternalAssetUrl(url)) return false
    }
    return true
  }
  function hasNamedAttr(attrs, name) {
    return new RegExp('(?:^|[\\s/])' + name + '\\s*=', 'i').test(String(attrs || ''))
  }
  function stripRelativeFetchAttrs(attrs) {
    return String(attrs || '').replace(
      /(^|[\s/])(src|srcset|poster|href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+))/gi,
      function (full, pre, name, dq, sq, uq) {
        var quoted = dq !== undefined && dq !== null
        var single = sq !== undefined && sq !== null
        var val = quoted ? dq : single ? sq : uq || ''
        var srcset = String(name).toLowerCase() === 'srcset'
        if (attrValueShouldKeep(val, srcset)) return full
        return pre
      },
    )
  }
  var out = String(html || '')
  out = out.replace(/<script\b([^>]*)>\s*<\/script>\s*/gi, function (full, attrs) {
    var next = stripRelativeFetchAttrs(attrs)
    if (hasNamedAttr(next, 'src')) return '<script' + next + '></script>'
    if (hasNamedAttr(attrs, 'src')) return ''
    return full
  })
  out = out.replace(/<link\b([^>]*)\/?>\s*/gi, function (full, attrs) {
    var next = stripRelativeFetchAttrs(attrs)
    if (hasNamedAttr(next, 'href')) return '<link' + next + '>'
    if (hasNamedAttr(attrs, 'href')) return ''
    return full
  })
  out = out.replace(
    /<(img|audio|video|source|track|a|iframe)\b([^>]*)(\/?)>/gi,
    function (_full, tag, attrs, close) {
      var next = stripRelativeFetchAttrs(attrs)
      return '<' + tag + next + (close === '/' ? ' /' : '') + '>'
    },
  )
  return out
}

export function orderJsFilesForInline(html, jsFiles) {
  var byPath = new Map(jsFiles)
  var ordered = []
  var seen = new Set()
  var re = /<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>\s*<\/script>/gi
  var m
  while ((m = re.exec(html))) {
    if (/^(?:[a-z]+:)?\/\//i.test(m[1]) || /^[a-z]+:/i.test(m[1])) continue
    var key = normalizeWorkspaceAssetPath(m[1])
    var content = byPath.get(key)
    if (content === undefined || seen.has(key)) continue
    ordered.push([key, content])
    seen.add(key)
  }
  var rest = jsFiles
    .filter(function (row) {
      return !seen.has(row[0])
    })
    .sort(function (a, b) {
      return a[0].localeCompare(b[0])
    })
  return ordered.concat(rest)
}

export function appendBeforeBodyClose(html, chunk) {
  if (!chunk) return html
  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, function () {
      return chunk + '\n</body>'
    })
  }
  return html + '\n' + chunk
}

export function assembleAppHtml(files, entry) {
  var htmlRaw = files[entry] || files['index.html']
  if (!htmlRaw) throw new Error('missing index.html')
  var cssFiles = []
  var jsFiles = []
  var keys = Object.keys(files)
  for (var i = 0; i < keys.length; i++) {
    var p = keys[i]
    if (isAppTestAssetPath(p)) continue
    if (p.endsWith('.css')) cssFiles.push([p, files[p]])
    if (p.endsWith('.js') || p.endsWith('.mjs')) jsFiles.push([p, files[p]])
  }
  // A generated page may replace every script tag or put its code inline.
  // Preserve arbitrary user scripts with the same filename in their original order.
  var starter = files['shared/records.js']
  var preload = starter && /^;\(function installAppRecordsV[12]\(\) \{/.test(starter)
  var orderedJs = orderJsFilesForInline(htmlRaw, preload
    ? jsFiles.filter(function (row) { return row[0] !== 'shared/records.js' })
    : jsFiles)
  var assetPaths = cssFiles.concat(jsFiles).map(function (row) {
    return row[0]
  })
  var html = stripUnresolvedRelativeAssetTags(removeAssetTags(htmlRaw, assetPaths))
  if (preload) {
    var bootstrap = embedWorkspaceScript('shared/records.js', starter)
    html = /<head\b[^>]*>/i.test(html)
      ? html.replace(/<head\b[^>]*>/i, function (head) { return head + bootstrap })
      : html.replace(/^(\s*<!doctype[^>]*>)?/i, function (prefix) { return prefix + bootstrap })
  }
  var styleBlock = cssFiles
    .map(function (row) {
      return '<style>\n' + row[1] + '\n</style>'
    })
    .join('\n')
  var scriptBlock = orderedJs
    .map(function (row) {
      return embedWorkspaceScript(row[0], row[1])
    })
    .join('\n')
  if (styleBlock) {
    if (/<\/head>/i.test(html)) {
      html = html.replace(/<\/head>/i, function () {
        return styleBlock + '\n</head>'
      })
    } else html = styleBlock + '\n' + html
  }
  if (scriptBlock) html = appendBeforeBodyClose(html, scriptBlock)
  return html
}

export function getAssembleWorkspaceJs() {
  var baked = JSON.stringify(globalThis.__SEPZOK_SHELF_HOST__ || '')
  return [
    normalizeWorkspaceAssetPath,
    isAppTestAssetPath,
    stripModuleSyntax,
    escapeScriptForHtmlEmbed,
    escapeHtmlAttr,
    shelfKitId,
    hostedScriptSrcForWorkspacePath,
    embedWorkspaceScript,
    removeAssetTags,
    isRuntimeExternalAssetUrl,
    stripUnresolvedRelativeAssetTags,
    orderJsFilesForInline,
    appendBeforeBodyClose,
    assembleAppHtml,
  ]
    .map(function (fn) {
      return fn.toString()
    })
    .join('\n')
    .replaceAll("globalThis.__SEPZOK_SHELF_HOST__ || ''", baked)
}
