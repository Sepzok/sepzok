/**
 * A speech pack has one declared source URL. Region must not choose or fill it,
 * and getCloudRegion must not default a missing value to cn.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const SPEECH_TOKENS = [
  ['urlCn', /\burlCn\b/],
  ['urlIntl', /\burlIntl\b/],
  ['resolveSpeechPackRegion', /\bresolveSpeechPackRegion\b/],
  ['no_intl', /\bno_intl\b/],
  ['BuildRegion', /\bBuildRegion\b/],
  ['SpeechPackRegion', /\bSpeechPackRegion\b/],
  ['cnThirdParty', /\bcnThirdParty\b/],
  ['pack.intl', /\b(?:pack|row)\.intl\b/],
]

const REGION_DEFAULTS = [
  ['return cn', /return\s+['"]cn['"]/],
  ['global else cn', /\?\s*['"]global['"]\s*:\s*['"]cn['"]/],
  ['or cn', /\|\|\s*['"]cn['"]/],
]

function violations(rel, text, rules) {
  const errors = []
  for (const [label, re] of rules) {
    if (re.test(text)) errors.push(`${rel}: speech or cloud region selection reintroduced (${label})`)
  }
  return errors
}

export function speechPackSourceErrorsInText(rel, text) {
  return violations(rel, text, [...SPEECH_TOKENS, ...REGION_DEFAULTS])
}

function walkSources(dir, out) {
  if (!existsSync(dir)) return
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) {
      walkSources(path, out)
      continue
    }
    if (!name.endsWith('.ts') && !name.endsWith('.tsx')) continue
    if (name.endsWith('.test.ts') || name.endsWith('.test.tsx')) continue
    if (name.includes('.generated.')) continue
    out.push(path)
  }
}

export function speechPackSourceErrors(openRoot) {
  const errors = []
  const speechFiles = []
  walkSources(join(openRoot, 'src/lib/speech/ondevice'), speechFiles)
  speechFiles.push(join(openRoot, 'plugins/speech-capture/web/SpeechSettingsPanel.tsx'))
  speechFiles.push(join(openRoot, 'src/lib/ondevice/packDownload.ts'))
  const buildRegion =
    'apps/mobile-shell/android/plugin-api/src/main/kotlin/app/sepzok/runtime/speech/BuildRegion.kt'
  if (existsSync(join(openRoot, buildRegion))) {
    errors.push(`${buildRegion}: speech download still has a region`)
  }
  for (const path of speechFiles) {
    if (!existsSync(path)) continue
    errors.push(...speechPackSourceErrorsInText(relative(openRoot, path), readFileSync(path, 'utf8')))
  }
  const kotlin = [
    'plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/runtime/speech/SpeechPackManifest.kt',
    'plugins/ondevice-engine-sherpa/android/src/main/kotlin/app/sepzok/runtime/speech/SpeechOnDeviceCore.kt',
    'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime/PocketApp.kt',
    'apps/mobile-shell/android/plugin-api/src/main/kotlin/app/sepzok/plugin/PluginRegistry.kt',
  ]
  for (const rel of kotlin) {
    const path = join(openRoot, rel)
    if (!existsSync(path)) continue
    errors.push(...violations(rel, readFileSync(path, 'utf8'), SPEECH_TOKENS))
  }
  for (const rel of [
    'src/lib/cloud/cloudRegion.ts',
    'src/lib/cloud/stub.ts',
    'src/lib/cloud/commercial-core.ts',
  ]) {
    errors.push(...violations(rel, readFileSync(join(openRoot, rel), 'utf8'), REGION_DEFAULTS))
  }
  const speechJsonRel = 'plugins/ondevice-engine-sherpa/speech-packs.json'
  const speechJson = readFileSync(join(openRoot, speechJsonRel), 'utf8')
  if (speechJson.includes('"intl"')) {
    errors.push(`${speechJsonRel}: pack source is still named intl`)
  }
  const generatorRel = 'packages/plugin-tools/generate-ondevice-packs.mjs'
  errors.push(...violations(generatorRel, readFileSync(join(openRoot, generatorRel), 'utf8'), SPEECH_TOKENS))
  return errors
}
