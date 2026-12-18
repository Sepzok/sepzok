/**
 * Open a local staging preview in the OS browser.
 * Cursor chat `file://` links intermittently show「打不开网页」; the files are
 * fine — open via `open` / `xdg-open` after write instead of relying on the click.
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import { pathToFileURL } from 'node:url'

export function assertLocalPreviewReadable(indexHtml, videoPath) {
  if (!fs.existsSync(indexHtml)) {
    throw new Error(`preview missing: ${indexHtml}`)
  }
  if (!fs.existsSync(videoPath)) {
    throw new Error(`preview video missing: ${videoPath}`)
  }
  const size = fs.statSync(videoPath).size
  if (size < 100) {
    throw new Error(`preview video too small (${size}B): ${videoPath}`)
  }
}

/**
 * @param {string} indexHtml absolute path to preview/index.html
 * @param {string} videoPath absolute path to the referenced webm
 * @returns {{ href: string, opened: boolean }}
 */
export function openLocalPreview(indexHtml, videoPath) {
  assertLocalPreviewReadable(indexHtml, videoPath)
  const href = pathToFileURL(indexHtml).href
  let opened = false
  if (process.platform === 'darwin') {
    const r = spawnSync('open', [indexHtml], { encoding: 'utf8' })
    opened = r.status === 0
    if (!opened) {
      console.warn('[open-local-preview] open failed', r.stderr || r.stdout)
    }
  } else if (process.platform === 'linux') {
    const r = spawnSync('xdg-open', [indexHtml], { encoding: 'utf8' })
    opened = r.status === 0
    if (!opened) {
      console.warn('[open-local-preview] xdg-open failed', r.stderr || r.stdout)
    }
  }
  return { href, opened }
}
