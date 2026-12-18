import assert from 'node:assert/strict'
import { globSync, readFileSync } from 'node:fs'
import { describe, it } from 'node:test'

// Plugins register and the Android activity builds its fields in MainActivity.onCreate, before
// the user accepts the privacy policy. App-store privacy scans flag any of these APIs on that path,
// so class fields and init blocks must defer them (by lazy, or inside the rpc that needs them).
const PRIVACY_API =
  /\b(getDefaultSensor|getSensorList|SENSOR_SERVICE|TELEPHONY_SERVICE|getInstalledPackages|getInstalledApplications|getMacAddress|getConnectionInfo|ANDROID_ID|getDeviceId|getImei|getMeid|getSubscriberId|getSimSerialNumber|getSerial|getAccounts|ContactsContract)\b/

type Hit = { line: number; text: string }

function indentOf(line: string): number {
  return line.length - line.trimStart().length
}

const FIELD =
  /^(?:(?:private|internal|protected|public|override|lateinit|const|@Volatile)\s+)*(?:val|var)\s+\w+(?:\s*:\s*[^=]+?)?\s*=(?!=)/

/** Top-level and class-body fields with an eager initializer, and class init blocks, that touch PRIVACY_API. */
export function eagerPrivacyHits(source: string): Hit[] {
  const lines = source.split('\n')
  const hits: Hit[] = []
  let topLevel = ''
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    const indent = indentOf(line)
    const head = line.trim()
    if (indent === 0 && head !== '' && head !== '}') topLevel = head
    if (indent !== 0 && indent !== 4) continue
    if (indent === 4 && /^(?:(?:private|internal|public|inline|suspend)\s+)*fun\b/.test(topLevel)) continue
    const field = FIELD.test(head)
    const initBlock = indent === 4 && /^init\s*\{/.test(head)
    if (!field && !initBlock) continue
    let end = i + 1
    while (end < lines.length && (lines[end].trim() === '' || indentOf(lines[end]) > indent)) end += 1
    if (initBlock && end < lines.length && lines[end].trim() === '}') end += 1
    const body = lines.slice(i, end).join('\n')
    if (PRIVACY_API.test(body)) hits.push({ line: i + 1, text: head })
  }
  return hits
}

describe('native privacy APIs stay off the pre-consent path', () => {
  it('detects eager fields and init blocks, ignores lazy fields and function bodies', () => {
    const eager = [
      'class A(context: Context) {',
      '    private val sm =',
      '        context.getSystemService(Context.SENSOR_SERVICE) as SensorManager',
      '    private val accel: Sensor? = sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)',
      '    init {',
      '        val pm = context.packageManager.getInstalledPackages(0)',
      '    }',
      '}',
    ].join('\n')
    assert.deepEqual(
      eagerPrivacyHits(eager).map((h) => h.line),
      [2, 4, 5],
    )
    const deferred = [
      'class B(context: Context) {',
      '    private val sm: SensorManager by lazy {',
      '        context.getSystemService(Context.SENSOR_SERVICE) as SensorManager',
      '    }',
      '    private val accel: Sensor? by lazy { sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) }',
      '    private val count = 0',
      '    fun rpc() {',
      '        val s = sm.getSensorList(Sensor.TYPE_ALL)',
      '    }',
      '}',
    ].join('\n')
    assert.deepEqual(eagerPrivacyHits(deferred), [])
    const topLevel = [
      'private val installed = pm.getInstalledApplications(0)',
      'fun probe(context: Context) {',
      '    val sm = context.getSystemService(Context.SENSOR_SERVICE)',
      '}',
    ].join('\n')
    assert.deepEqual(
      eagerPrivacyHits(topLevel).map((h) => h.line),
      [1],
    )
  })

  it('legal packs disclose motion sensors while a plugin reads them', () => {
    const readers = globSync('plugins/*/android/src/main/**/*.kt').filter((file) =>
      /\b(getDefaultSensor|getSensorList)\b/.test(readFileSync(file, 'utf8')),
    )
    if (readers.length === 0) return
    const zh = ['privacy-policy', 'personal-info-list'].map((id) =>
      readFileSync(`public/legal/zh-CN/${id}.html`, 'utf8'),
    )
    const en = ['privacy-policy', 'personal-info-list'].map((id) =>
      readFileSync(`public/legal/en/${id}.html`, 'utf8'),
    )
    for (const page of zh) assert.match(page, /加速度传感器、陀螺仪与姿态传感器/)
    for (const page of en) assert.match(page, /accelerometer, gyroscope, and orientation/)
  })

  it('plugin and Android app sources do not touch privacy APIs while constructing', () => {
    const files = [
      ...globSync('plugins/*/android/src/main/**/*.kt'),
      ...globSync('apps/mobile-shell/android/app/src/main/**/*.{kt,java}'),
    ]
    assert.ok(files.some((f) => f.endsWith('MotionCore.kt')), 'plugin sources not found')
    const offenders = files.flatMap((file) =>
      eagerPrivacyHits(readFileSync(file, 'utf8')).map((h) => `${file}:${h.line}: ${h.text}`),
    )
    assert.deepEqual(offenders, [])
  })
})
