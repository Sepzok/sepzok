import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

export const MAIN_MANIFEST = join(
  'apps/mobile-shell/android/app/src/main/AndroidManifest.xml',
)

/** Non-core permissions that must only appear in plugin manifests. */
export const FORBIDDEN_IN_MAIN = [
  'android.permission.RECORD_AUDIO',
  'android.permission.MODIFY_AUDIO_SETTINGS',
  'android.permission.VIBRATE',
  'android.permission.BLUETOOTH',
  'android.permission.BLUETOOTH_ADMIN',
  'android.permission.BLUETOOTH_SCAN',
  'android.permission.BLUETOOTH_CONNECT',
  'android.permission.BLUETOOTH_ADVERTISE',
  'android.permission.NEARBY_WIFI_DEVICES',
  'android.permission.CHANGE_WIFI_STATE',
  'android.permission.CHANGE_WIFI_MULTICAST_STATE',
  'android.permission.CAMERA',
]

/** Permission names each plugin must declare (subset guard). */
export const PLUGIN_REQUIRED_PERMISSIONS = {
  'speech-capture': [
    'android.permission.RECORD_AUDIO',
    'android.permission.MODIFY_AUDIO_SETTINGS',
  ],
  'device-bridge': ['android.permission.VIBRATE'],
  'capture-consent': ['android.permission.CAMERA'],
  'composition-input': ['android.permission.RECORD_AUDIO'],
  'node-nearby': [
    'android.permission.BLUETOOTH',
    'android.permission.BLUETOOTH_ADMIN',
    'android.permission.BLUETOOTH_SCAN',
    'android.permission.BLUETOOTH_CONNECT',
    'android.permission.BLUETOOTH_ADVERTISE',
    'android.permission.NEARBY_WIFI_DEVICES',
    'android.permission.CHANGE_WIFI_STATE',
    'android.permission.CHANGE_WIFI_MULTICAST_STATE',
  ],
  'lan-core': [
    'android.permission.NEARBY_WIFI_DEVICES',
    'android.permission.CHANGE_WIFI_STATE',
    'android.permission.CHANGE_WIFI_MULTICAST_STATE',
  ],
  'nearby-transfer': ['android.permission.CHANGE_WIFI_MULTICAST_STATE'],
  'cast-display': [
    'android.permission.NEARBY_WIFI_DEVICES',
    'android.permission.CHANGE_WIFI_STATE',
    'android.permission.CHANGE_WIFI_MULTICAST_STATE',
  ],
}

const USES_PERMISSION_RE =
  /<uses-permission\b[^>]*android:name="([^"]+)"/g

export function parseManifestPermissions(xml) {
  const out = new Set()
  for (const match of xml.matchAll(USES_PERMISSION_RE)) {
    out.add(match[1])
  }
  return out
}

export function pluginManifestPath(root, pluginId) {
  return join(root, 'plugins', pluginId, 'android/src/main/AndroidManifest.xml')
}

export function pluginManifestPermissions(root, pluginId) {
  const path = pluginManifestPath(root, pluginId)
  if (!existsSync(path)) return new Set()
  return parseManifestPermissions(readFileSync(path, 'utf8'))
}

export function mainManifestPermissions(root) {
  return parseManifestPermissions(
    readFileSync(join(root, MAIN_MANIFEST), 'utf8'),
  )
}

export function mergedPermissionsForPlugins(root, pluginIds) {
  const merged = new Set(mainManifestPermissions(root))
  for (const id of pluginIds) {
    for (const p of pluginManifestPermissions(root, id)) {
      merged.add(p)
    }
  }
  return merged
}

export function forbiddenInMainManifest(root) {
  const declared = mainManifestPermissions(root)
  return FORBIDDEN_IN_MAIN.filter((p) => declared.has(p))
}

/**
 * Every `<uses-permission …>` element, including multi-line ones.
 * `tools:*` attributes are dropped: they steer the manifest merger but do not change the APK.
 */
const USES_PERMISSION_ELEMENT_RE = /<uses-permission(?=[\s/>])([^>]*)>/g
const XML_ATTR_RE = /([\w:.-]+)="([^"]*)"/g

export function parseManifestPermissionDeclarations(xml) {
  const out = []
  for (const match of xml.matchAll(USES_PERMISSION_ELEMENT_RE)) {
    const attrs = {}
    for (const a of match[1].matchAll(XML_ATTR_RE)) {
      if (a[1].startsWith('tools:')) continue
      attrs[a[1]] = a[2]
    }
    const name = attrs['android:name']
    if (!name) continue
    delete attrs['android:name']
    out.push({ name, attrs })
  }
  return out
}

/** Open plugin ids that have an Android manifest in `root/plugins`. */
export function androidPluginIds(root) {
  const dir = join(root, 'plugins')
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((id) => existsSync(pluginManifestPath(root, id)))
    .sort()
}

/** permission name -> [{ owner, attrs }] for the main manifest and every plugin. */
export function permissionDeclarations(root) {
  const byName = new Map()
  const add = (owner, xml) => {
    for (const decl of parseManifestPermissionDeclarations(xml)) {
      if (!byName.has(decl.name)) byName.set(decl.name, [])
      byName.get(decl.name).push({ owner, attrs: decl.attrs })
    }
  }
  add('main', readFileSync(join(root, MAIN_MANIFEST), 'utf8'))
  for (const id of androidPluginIds(root)) {
    add(id, readFileSync(pluginManifestPath(root, id), 'utf8'))
  }
  return byName
}

/**
 * Plugins that declare the same permission must agree on its attributes
 * (`maxSdkVersion`, `usesPermissionFlags`). Otherwise the manifest merger fails
 * or the merged APK keeps only one side's meaning.
 */
export function permissionAttributeConflicts(declarations) {
  const conflicts = []
  for (const [name, decls] of declarations) {
    const distinct = new Set(decls.map((d) => JSON.stringify(Object.entries(d.attrs).sort())))
    if (distinct.size > 1) conflicts.push({ name, owners: decls.map((d) => d.owner) })
  }
  return conflicts
}

/** permission name -> sorted plugin ids (main manifest excluded). */
export function permissionOwners(declarations) {
  const out = {}
  for (const [name, decls] of [...declarations].sort(([a], [b]) => a.localeCompare(b))) {
    const owners = decls.map((d) => d.owner).filter((o) => o !== 'main').sort()
    if (owners.length) out[name] = owners
  }
  return out
}

/**
 * Reviewed owners per permission in the open plugin tree. Adding a plugin that declares a
 * permission (or dropping one) must change this ledger in the same commit, so duplicates are
 * a conscious decision. Shared entries are each owner's own feature, not a leftover.
 */
export const PERMISSION_OWNER_LEDGER = {
  'android.permission.ACCESS_COARSE_LOCATION': ['device-position'],
  'android.permission.ACCESS_FINE_LOCATION': ['device-position'],
  'android.permission.ACTIVITY_RECOGNITION': ['step-counter'],
  'android.permission.BLUETOOTH': ['node-nearby'],
  'android.permission.BLUETOOTH_ADMIN': ['node-nearby'],
  'android.permission.BLUETOOTH_ADVERTISE': ['node-nearby'],
  'android.permission.BLUETOOTH_CONNECT': ['node-nearby'],
  'android.permission.BLUETOOTH_SCAN': ['node-nearby'],
  'android.permission.CAMERA': ['capture-consent'],
  // Shared: each LAN-facing plugin switches its own multicast / Wi-Fi scan.
  'android.permission.CHANGE_WIFI_MULTICAST_STATE': ['cast-display', 'lan-core', 'nearby-transfer', 'node-nearby'],
  'android.permission.CHANGE_WIFI_STATE': ['cast-display', 'lan-core', 'node-nearby'],
  'android.permission.MODIFY_AUDIO_SETTINGS': ['speech-capture'],
  'android.permission.NEARBY_WIFI_DEVICES': ['cast-display', 'lan-core', 'node-nearby'],
  'android.permission.READ_EXTERNAL_STORAGE': ['gallery-wide-read'],
  'android.permission.READ_MEDIA_IMAGES': ['gallery-wide-read'],
  'android.permission.READ_MEDIA_VIDEO': ['gallery-wide-read'],
  // Shared: alarm-exact and alert-fullscreen each re-arm after reboot.
  'android.permission.RECEIVE_BOOT_COMPLETED': ['alarm-exact', 'alert-fullscreen'],
  // Shared: the dictation IME and speech-capture each record audio on their own surface.
  'android.permission.RECORD_AUDIO': ['composition-input', 'speech-capture'],
  'android.permission.REQUEST_INSTALL_PACKAGES': ['install-unknown'],
  'android.permission.SCHEDULE_EXACT_ALARM': ['alarm-exact'],
  'android.permission.USE_FULL_SCREEN_INTENT': ['alert-fullscreen'],
  'android.permission.VIBRATE': ['device-bridge'],
}
