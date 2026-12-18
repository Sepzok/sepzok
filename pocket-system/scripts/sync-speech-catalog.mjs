import { readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const catalogPath = join(root, 'src/lib/agent/platform-examples/catalog.ts')
const examplesDir = join(root, 'src/lib/agent/platform-examples')

function replaceEntry(catalog, id, nextId, patch) {
  const start = catalog.indexOf(`id: "${id}"`)
  if (start < 0) throw new Error('missing ' + id)
  const next = catalog.indexOf(`id: "${nextId}"`, start + 1)
  if (next < 0) throw new Error('missing next after ' + id)
  const chunk = catalog.slice(start, next)
  const bodyStart = chunk.indexOf('body: "')
  if (bodyStart < 0) throw new Error('missing body for ' + id)
  const absBody = start + bodyStart
  const absBodyVal = absBody + 'body: "'.length
  let i = absBodyVal
  while (i < catalog.length) {
    if (catalog[i] === '\\') {
      i += 2
      continue
    }
    if (catalog[i] === '"') break
    i++
  }
  const body = readFileSync(join(examplesDir, patch.filename), 'utf8')
  const escaped = JSON.stringify(body)
  let out =
    catalog.slice(0, absBody) +
    'body: ' +
    escaped +
    catalog.slice(i + 1)
  out = out.replace(
    new RegExp(
      `id: "${id}",\\n    filename: "${patch.filename}",\\n    title: "[^"]*"`,
    ),
    `id: "${id}",\n    filename: "${patch.filename}",\n    title: "${patch.title}"`,
  )
  out = out.replace(
    new RegExp(`id: "${id}",[\\s\\S]*?description: "[^"]*"`),
    (m) => m.replace(/description: "[^"]*"/, `description: "${patch.description}"`),
  )
  return out
}

let catalog = readFileSync(catalogPath, 'utf8')
catalog = replaceEntry(catalog, 'speech-tts', 'speech-asr', {
  filename: 'speech-tts.js',
  title: '语音合成 sepzok.speech.speak',
  description: 'TTS；云端或安装版本机；禁硬编码 Key',
})
catalog = replaceEntry(catalog, 'speech-asr', 'speech-asr-webaudio', {
  filename: 'speech-asr.js',
  title: '宿主采集 + 按句识别 sepzok.speech.record',
  description: '按住说话 → sepzok.speech.record → recognize；云端或本机',
})
writeFileSync(catalogPath, catalog)
console.log('synced speech catalog entries')
