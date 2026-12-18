import { readStudioViewSource } from '../../../scripts/lib/read-studio-source.mjs'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { describe, it } from 'node:test'
import {
  getOfficialHarnessPack,
  OFFICIAL_HARNESS_IDS,
  parseStudioHarnessPack,
} from '../../lib/agent/harnessPacks/index.ts'
import { appWorkbenchFeaturesForPack } from './pieces/appFeatures.ts'


function communityLightApp(over: Record<string, unknown> = {}) {
  return parseStudioHarnessPack({
    format: 'sepzap-studio-harness',
    version: 1,
    id: 'community.appish',
    title: '社区应用',
    domain: 'custom',
    workspace: 'light-app',
    systemPrompt: '做轻应用。',
    tools: ['list_files', 'read_file', 'write_file', 'finish'],
    ...over,
  })
}

describe('workbench features for pack', () => {
  it('keeps official.app onboarding', () => {
    const pack = getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.app)
    const features = appWorkbenchFeaturesForPack(pack, true, '说说你想改什么')
    assert.equal(features.showCreateGuide, true)
    assert.equal(features.emptyLead, 'create-guide')
    assert.equal(features.composerPlaceholder, '')
  })

  it('keeps a community placeholder when that pack opts into the guide', () => {
    const pack = communityLightApp({
      composerPlaceholder: '接着写',
      chrome: { createGuide: true },
    })
    const features = appWorkbenchFeaturesForPack(pack, true, '说说你想改什么')
    assert.equal(features.showCreateGuide, true)
    assert.equal(features.composerPlaceholder, '接着写')
  })

  it('community light-app uses pack copy, not official examples', () => {
    const pack = communityLightApp({
      emptyNotice: '从这句开始',
      composerPlaceholder: '接着写',
    })
    const features = appWorkbenchFeaturesForPack(pack, false, '写应用')
    assert.equal(features.showCreateGuide, false)
    assert.equal(features.emptyLead, 'notice')
    assert.equal(features.noticeText, '从这句开始')
    assert.equal(features.composerPlaceholder, '接着写')
  })

  it('AppStudioView keeps light-app chrome when the island is a voxel world', async () => {
    const studio = readStudioViewSource()
    assert.match(
      studio,
      /resolvePackForStudioChrome\(\{\s*surface: 'app',/,
    )
    assert.match(studio, /useAppStudioRun/)
    assert.match(studio, /describeStudioSurface/)
    assert.match(studio, /surfaceAllow/)
    assert.match(studio, /\.\.\.surfaceAllow/)
    assert.doesNotMatch(studio, /voxelModuleOn/)
    assert.doesNotMatch(studio, /allowVoxelModule/)
    assert.doesNotMatch(studio, /voxelWorkbenchFeatures/)
    assert.doesNotMatch(studio, /harnessSurface:\s*'voxel'/)
    assert.match(
      studio,
      /emptyStarterPreview = isEmptyStarterApp\(rainFiles\)/,
    )
    assert.doesNotMatch(studio, /emptyStarterPreview = !voxelPreview/)
    assert.match(studio, /<PreviewFrame/)
    assert.match(studio, /stage=\{/)
    // e1e637baa: the voxel stage is registered by the voxel-preview plugin.
    const stagePlugin = await readFile(
      new URL('../../voxel-preview/activate.tsx', import.meta.url),
      'utf8',
    )
    assert.match(stagePlugin, /chrome="stage"/)
    assert.match(studio, /surface\.hidesCreateGuide/)
  })

  it('failed pin leaves the empty slot blank', () => {
    const features = appWorkbenchFeaturesForPack(null, false, '写应用')
    assert.equal(features.showCreateGuide, false)
    assert.equal(features.emptyLead, 'none')
    assert.equal(features.noticeText, undefined)
  })
})
