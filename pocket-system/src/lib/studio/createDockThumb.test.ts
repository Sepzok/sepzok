import { readStudioCss } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  createDockActiveTestId,
  readCreateDockThumbRect,
} from './createDockThumb.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('createDockThumb', () => {
  it('maps the pressed page to the dock tab test id', () => {
    assert.equal(createDockActiveTestId({ ideaOpen: true }), 'create-open-idea')
    assert.equal(
      createDockActiveTestId({ processOpen: true }),
      'create-open-process',
    )
    assert.equal(createDockActiveTestId({ planOpen: true }), 'create-open-plan')
    assert.equal(
      createDockActiveTestId({ previewOpen: true }),
      'create-open-preview',
    )
    assert.equal(createDockActiveTestId({}), null)
    assert.equal(
      createDockActiveTestId({ ideaOpen: true, planOpen: true }),
      'create-open-idea',
    )
  })

  it('reads the active tab box relative to the dock', () => {
    const dock = {
      getBoundingClientRect: () => ({ left: 10, top: 100, width: 300, height: 48 }),
    }
    const active = {
      getBoundingClientRect: () => ({
        left: 90,
        top: 104,
        width: 60,
        height: 44,
      }),
    }
    assert.deepEqual(readCreateDockThumbRect(dock, active), {
      left: 80,
      top: 4,
      width: 60,
      height: 44,
    })
    assert.equal(readCreateDockThumbRect(dock, null), null)
    assert.equal(
      readCreateDockThumbRect(dock, {
        getBoundingClientRect: () => ({
          left: 90,
          top: 104,
          width: 1,
          height: 44,
        }),
      }),
      null,
    )
  })

  it('does not mount a process dock under the composer', () => {
    const sheet = readFileSync(
      join(here, '../../views/studio/StudioCreateSheet.tsx'),
      'utf8',
    )
    assert.doesNotMatch(sheet, /StudioCreateProcessDock/)
    const css = readStudioCss()
    const lightAppCss = readFileSync(
      join(here, '../../light-app/light-app.css'),
      'utf8',
    )
    assert.match(css, /\.studio-create-page-thumb/)
    assert.match(
      css,
      /\.studio-create-page-thumb\.is-ready[\s\S]*?transition:/,
    )
    assert.match(
      css,
      /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.studio-create-page-thumb[\s\S]*?transition:\s*none/,
    )
    // Pressed process control moved with the light-app sheet styles.
    assert.match(
      lightAppCss,
      /\.studio-create-open-chat\[aria-pressed='true'\][\s\S]*?background:\s*transparent/,
    )
  })
})
