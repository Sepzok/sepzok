import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import test from 'node:test'

const RUNTIME_ROOT = path.resolve(
  process.cwd(),
  'apps/mobile-shell/android/app/src/main/java/app/sepzok/runtime',
)

function walkKotlin(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walkKotlin(full, out)
    else if (entry.isFile() && entry.name.endsWith('.kt')) out.push(full)
  }
  return out
}

test('every Android runtime file creating a WebView overrides onRenderProcessGone', () => {
  const ktFiles = walkKotlin(RUNTIME_ROOT)
  const webViewCreators = ktFiles.filter((file) =>
    /\bWebView\s*\(/.test(fs.readFileSync(file, 'utf8')),
  )
  assert.ok(
    webViewCreators.length >= 5,
    `expected >= 5 files creating WebView, got ${webViewCreators.length}`,
  )
  const missing = webViewCreators.filter(
    (file) => !fs.readFileSync(file, 'utf8').includes('override fun onRenderProcessGone('),
  )
  assert.deepEqual(
    missing.map((f) => path.relative(RUNTIME_ROOT, f)),
    [],
    'Every WebView host must override onRenderProcessGone so a renderer crash/kill does not terminate the app process',
  )
})

test('StudioLivePreview scales capture bitmaps and guards Throwable/OOM', () => {
  const src = fs.readFileSync(path.join(RUNTIME_ROOT, 'studio/StudioLivePreview.kt'), 'utf8')
  const capture = fs.readFileSync(path.join(RUNTIME_ROOT, 'studio/StudioLivePreviewCapture.kt'), 'utf8')
  assert.match(src, /fun scaledCaptureDimensions\(/)
  assert.match(capture, /scaledCaptureDimensions\(w, h\)/)
  assert.match(capture, /catch \(_: Throwable\)/)
  assert.match(capture, /activity\.isFinishing \|\| activity\.isDestroyed/)
})

test('StudioAppVersions destroys migration WebView in finally even on timeout', () => {
  const src = fs.readFileSync(path.join(RUNTIME_ROOT, 'studio/StudioAppVersions.kt'), 'utf8')
  assert.match(src, /fun destroyOnce\(\)/)
  assert.match(src, /finally\s*\{\s*main\.post\s*\{\s*destroyOnce\(\)\s*\}/)
})

test('StudioToolHost synchronizes errors/consoles reads and catches Throwable on capture', () => {
  const src = fs.readFileSync(path.join(RUNTIME_ROOT, 'studio/StudioToolHost.kt'), 'utf8')
  assert.match(src, /synchronized\(existingBridge\.errors\)/)
  assert.match(src, /synchronized\(errors\)\s*\{\s*Pair\(consoles\.toList\(\), errors\.toList\(\)\)/)
  assert.match(src, /if \(liveWeb === view\)/)
})

test('PocketApp excludes TRIM_MEMORY_UI_HIDDEN from crash log writes', () => {
  const src = fs.readFileSync(path.join(RUNTIME_ROOT, 'PocketApp.kt'), 'utf8')
  assert.match(src, /fun shouldRecordTrimMemory\(level: Int\): Boolean/)
  assert.match(src, /TRIM_MEMORY_RUNNING_CRITICAL/)
  assert.match(src, /TRIM_MEMORY_MODERATE/)
})

test('every Android runtime shouldInterceptRequest is wrapped with HostCrashGuard.guardIntercept', () => {
  const ktFiles = walkKotlin(RUNTIME_ROOT)
  const interceptors = ktFiles.filter((file) =>
    fs.readFileSync(file, 'utf8').includes('override fun shouldInterceptRequest('),
  )
  assert.ok(
    interceptors.length >= 4,
    `expected >= 4 files overriding shouldInterceptRequest, got ${interceptors.length}`,
  )
  const missing = interceptors.filter(
    (file) => !fs.readFileSync(file, 'utf8').includes('HostCrashGuard.guardIntercept('),
  )
  assert.deepEqual(
    missing.map((f) => path.relative(RUNTIME_ROOT, f)),
    [],
    'Every shouldInterceptRequest must wrap its body in HostCrashGuard.guardIntercept so IO-thread exceptions never abort the app',
  )
})

test('StudioAgentHarness.inject avoids Regex.replaceFirst with interpolated replacement', () => {
  const src = fs.readFileSync(
    path.join(RUNTIME_ROOT, 'studio/StudioAgentHarness.kt'),
    'utf8',
  )
  assert.doesNotMatch(src, /replaceFirst\s*\(\s*close\s*,/)
  assert.match(src, /close\.find\(html\)/)
})

test('no Android runtime Kotlin file passes an interpolated string to Regex.replace/replaceFirst', () => {
  const unsafe = /\.replace(?:First)?\(\s*[a-zA-Z_][a-zA-Z0-9_]*\s*,\s*"[^"]*\$(?!\d)/
  const bad = []
  for (const file of walkKotlin(RUNTIME_ROOT)) {
    const lines = fs.readFileSync(file, 'utf8').split('\n')
    lines.forEach((line, idx) => {
      if (unsafe.test(line) && !line.trimStart().startsWith('//')) {
        bad.push(`${path.relative(RUNTIME_ROOT, file)}:${idx + 1}: ${line.trim()}`)
      }
    })
  }
  assert.deepEqual(
    bad,
    [],
    'Do not pass interpolated strings to Regex.replace/replaceFirst (use lambda or substring)',
  )
})

test('NativeCrashLog installs global uncaught containment and main-looper guard', () => {
  const src = fs.readFileSync(path.join(RUNTIME_ROOT, 'NativeCrashLog.kt'), 'utf8')
  assert.match(src, /HostCrashGuard\.shouldForwardToDefaultHandler\(/)
  assert.match(src, /HostCrashGuard\.installMainLooperGuard\(/)
})
