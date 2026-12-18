import { randomBytes, X509Certificate } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { detectLanIpv4 } from './nearby-pick-host.mjs'
import { claimsPublisher, packSignerCommonName } from './pack-signer-name.mjs'
import { createPlayerPackPem } from './player-pack-cert.mjs'
import { packageNameFor, padVersionName } from './player-package-rewriter.mjs'
import { detectPlaceholderLength, rewritePlayerTemplateZip } from './player-zip-rewriter.mjs'
import { normalizeStripAssetPrefixes } from './player-strip-prefixes.mjs'
import { resolveOneWayHomeDir } from './sepzok-data-dir.mjs'

export const PACK_APK_OK = '/__sepzok/pack-installer/ok'
export const PACK_APK_PACK = '/__sepzok/pack-installer'
export const PACK_APK_FILE_PREFIX = '/__sepzok/pack-installer/file/'
export const PACK_APK_LOCAL_PREFIX = '/__sepzok/pack-installer/local/'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(here, '..', '..')
const DOWNLOAD_TTL_MS = 30 * 60 * 1000

function ok(body = {}) {
  return { ok: true, status: 200, body }
}

function err(status, error, code = 'pack_apk') {
  return { ok: false, status, body: { error, code } }
}

export function resolvePackHome(home = homedir(), env = process.env) {
  const explicit = String(env.ZAOGET_PACK_DIR || '').trim()
  if (explicit) return explicit
  return resolveOneWayHomeDir(home, ['.sepzap', 'player-pack'], ['.pocket', 'player-pack'])
}

const embeddedLocalTemplate = join(
  repoRoot,
  'plugins/pack-apk/android/src/main/assets/player-template.apk',
)

function embedPathForKind(kind, embedPath) {
  if (kind === 'cloud') return null
  return embedPath || embeddedLocalTemplate
}

export function resolvePlayerTemplate({
  env = process.env,
  home = homedir(),
  kind = 'local',
  embedPath = embeddedLocalTemplate,
} = {}) {
  if (kind === 'cloud') return null
  const explicit = String(env.ZAOGET_PLAYER_TEMPLATE || '').trim()
  if (explicit) {
    if (!existsSync(explicit)) {
      throw new Error(`ZAOGET_PLAYER_TEMPLATE missing: ${explicit}`)
    }
    return explicit
  }
  const cached = join(resolvePackHome(home, env), 'player-template.apk')
  const embedded = embedPathForKind(kind, embedPath)
  if (existsSync(embedded)) {
    const embedNewer =
      !existsSync(cached) || statSync(embedded).mtimeMs > statSync(cached).mtimeMs
    if (embedNewer) {
      mkdirSync(dirname(cached), { recursive: true })
      copyFileSync(embedded, cached)
    }
    return cached
  }
  if (existsSync(cached)) return cached
  return null
}

export function resolveApkSigner(env = process.env) {
  const home = String(env.ANDROID_HOME || env.ANDROID_SDK_ROOT || '').trim()
  if (!home) return null
  const buildTools = join(home, 'build-tools')
  if (!existsSync(buildTools)) return null
  const versions = readdirSync(buildTools)
    .filter((name) => existsSync(join(buildTools, name)))
    .sort()
    .reverse()
  const binName = process.platform === 'win32' ? 'apksigner.bat' : 'apksigner'
  for (const version of versions) {
    const bin = join(buildTools, version, binName)
    if (existsSync(bin)) return bin
  }
  return null
}

function fileNameFor(name, versionCode) {
  const slug = String(name || '')
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    || 'app'
  return `${slug}-${versionCode}.apk`
}

function readJson(path, fallback) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return fallback
  }
}

function nextVersionCode(packHome, packageName) {
  const path = join(packHome, 'versions.json')
  const all = readJson(path, {})
  const next = Number(all[packageName] || 0) + 1
  all[packageName] = next
  mkdirSync(packHome, { recursive: true })
  writeFileSync(path, JSON.stringify(all, null, 2))
  return next
}

function loadOrCreatePem(packHome, packageName, appName) {
  const dir = join(packHome, 'keys', packageName)
  const keyPath = join(dir, 'key.pem')
  const certPath = join(dir, 'cert.pem')
  if (existsSync(keyPath) && existsSync(certPath)) {
    const certPem = readFileSync(certPath, 'utf8')
    const subject = new X509Certificate(certPem).subject
    if (!claimsPublisher(subject)) {
      return {
        keyPem: readFileSync(keyPath, 'utf8'),
        certPem,
      }
    }
    try {
      unlinkSync(keyPath)
    } catch {
      /* replace the publisher-named cert */
    }
    try {
      unlinkSync(certPath)
    } catch {
      /* replace the publisher-named cert */
    }
  }
  const created = createPlayerPackPem(packSignerCommonName(appName))
  mkdirSync(dir, { recursive: true })
  writeFileSync(keyPath, created.keyPem)
  writeFileSync(certPath, created.certPem)
  return created
}

function signApk(signer, unsigned, signed, keyPemPath, certPemPath) {
  const result = spawnSync(
    signer,
    [
      'sign',
      '--v1-signing-enabled',
      'true',
      '--v2-signing-enabled',
      'true',
      '--v3-signing-enabled',
      'true',
      '--key',
      keyPemPath,
      '--cert',
      certPemPath,
      '--out',
      signed,
      unsigned,
    ],
    { encoding: 'utf8' },
  )
  if (result.status !== 0) {
    throw new Error((result.stderr || result.stdout || 'apksigner failed').trim())
  }
}

function decodeIconMap(iconPngs) {
  const out = new Map()
  if (!iconPngs || typeof iconPngs !== 'object') return out
  for (const [size, raw] of Object.entries(iconPngs)) {
    const n = Number(size)
    if (!Number.isFinite(n) || typeof raw !== 'string' || !raw.trim()) continue
    out.set(n, Buffer.from(raw.trim(), 'base64'))
  }
  return out
}

export function createDesktopPackApkHost({
  env = process.env,
  home = homedir(),
  detectIp = detectLanIpv4,
  embedPath,
} = {}) {
  const downloads = new Map()

  function prune() {
    const now = Date.now()
    for (const [token, row] of downloads) {
      if (row.expiresAt <= now) downloads.delete(token)
    }
  }

  function remember(filePath, fileName) {
    prune()
    const token = randomBytes(24).toString('hex')
    downloads.set(token, {
      filePath,
      fileName,
      expiresAt: Date.now() + DOWNLOAD_TTL_MS,
    })
    return token
  }

  return {
    available() {
      try {
        const local = resolvePlayerTemplate({ env, home, kind: 'local', embedPath })
        const signer = resolveApkSigner(env)
        return ok({
          hasTemplate: Boolean(local),
          hasCloudTemplate: false,
          hasSigner: Boolean(signer),
          lanIp: detectIp() || '',
        })
      } catch (error) {
        return err(500, error instanceof Error ? error.message : String(error))
      }
    },

    getDownload(token) {
      prune()
      return downloads.get(String(token || '')) || null
    },

    pack(body, { requestHost = '', proto = 'http' } = {}) {
      const kind = String(body.templateKind || '').trim() === 'cloud' ? 'cloud' : 'local'
      if (kind === 'cloud') {
        return err(400, '不能打包需要账号的应用', 'unavailable')
      }
      const template = resolvePlayerTemplate({
        env,
        home,
        kind,
        embedPath,
      })
      const signer = resolveApkSigner(env)
      if (!template || !signer) {
        return err(501, '这台电脑还不能打成安装包。', 'unavailable')
      }
      const packageJson = String(body.packageJson || '').trim()
      const appId = String(body.appId || '').trim()
      const name = String(body.name || '').trim() || '应用'
      const packageKey = String(body.packageKey || '').trim()
      const userKey = String(body.userKey || '').trim()
      if (!packageJson || !appId) {
        return err(400, '缺少应用内容', 'bad_request')
      }
      const icons = decodeIconMap(body.iconPngs)
      if (icons.size === 0) {
        return err(400, '应用图标无法写入安装包', 'icon')
      }
      let stripAssetPrefixes
      try {
        stripAssetPrefixes = normalizeStripAssetPrefixes(body.stripAssetPrefixes)
      } catch (error) {
        return err(400, error instanceof Error ? error.message : String(error), 'bad_request')
      }
      const packHome = resolvePackHome(home, env)
      const seed = packageKey || appId
      const templateBytes = readFileSync(template)
      const placeholderLen = detectPlaceholderLength(templateBytes)
      const packageName = packageNameFor(userKey, seed, placeholderLen)
      const versionCode = nextVersionCode(packHome, packageName)
      const versionName = padVersionName(String(body.packageVersion || '').trim())
      const work = join(packHome, 'export')
      mkdirSync(work, { recursive: true })
      const unsigned = join(work, `unsigned-${packageName}.apk`)
      const fileName = fileNameFor(name, versionCode)
      const signed = join(work, fileName)
      const rewritten = rewritePlayerTemplateZip(
        templateBytes,
        {
          packageJson,
          name,
          appId,
          packageName,
          versionCode,
          versionName,
          stripAssetPrefixes,
        },
        (_zipPath, _raw, size) => {
          const png = icons.get(size)
          if (!png) throw new Error('应用图标无法写入安装包')
          return png
        },
      )
      writeFileSync(unsigned, rewritten.zip)
      const pem = loadOrCreatePem(packHome, packageName, name)
      const keyPath = join(packHome, 'keys', packageName, 'key.pem')
      const certPath = join(packHome, 'keys', packageName, 'cert.pem')
      if (!existsSync(keyPath)) writeFileSync(keyPath, pem.keyPem)
      if (!existsSync(certPath)) writeFileSync(certPath, pem.certPem)
      signApk(signer, unsigned, signed, keyPath, certPath)
      try {
        unlinkSync(unsigned)
      } catch {
        /* keep signed output */
      }
      const token = remember(signed, fileName)
      const lanIp = detectIp()
      const port = String(requestHost || '').split(':')[1] || ''
      const installUrl =
        lanIp && port ? `${proto}://${lanIp}:${port}${PACK_APK_FILE_PREFIX}${token}` : ''
      return ok({
        packageName,
        versionCode,
        versionName: versionName.trim(),
        fileName,
        token,
        downloadPath: `${PACK_APK_LOCAL_PREFIX}${token}`,
        installUrl,
      })
    },
  }
}

