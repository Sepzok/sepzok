import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const viewsDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const settingsDir = join(viewsDir, 'settings')

function readTsx(dir: string): string[] {
  return readdirSync(dir)
    .filter((name) => name.endsWith('.tsx'))
    .sort()
    .map((name) => readFileSync(join(dir, name), 'utf8'))
}

/**
 * Source text of the settings router and every page body it renders
 * (SettingsView, the page tables and their per-page files). Tests that lock
 * settings wiring read through this so moving a page body keeps them honest.
 */
export function readSettingsViewSources(): string {
  return [
    readFileSync(join(viewsDir, 'SettingsView.tsx'), 'utf8'),
    ...readTsx(settingsDir),
    ...readTsx(join(settingsDir, 'pages')),
  ].join('\n')
}

describe('readSettingsViewSources', () => {
  it('covers the router, the page tables and the per-page files', () => {
    const text = readSettingsViewSources()
    assert.match(text, /export const SettingsView/)
    assert.match(text, /renderKernelSettingsPage/)
    assert.match(text, /renderToolSettingsPage/)
    assert.match(text, /export function renderDeveloperHubSettingsPage/)
  })
})
