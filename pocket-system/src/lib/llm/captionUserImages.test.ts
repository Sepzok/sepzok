import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import type { ApiSettings } from '../../types'
import {
  createByokProvider,
  createOfficialProvider,
  POCKET_OFFICIAL_PROVIDER_ID,
} from './aiProviders.ts'
import { TEXT_EFFORT_TIERS } from './configSets.ts'
import {
  foldUserImagesForNonVision,
  resetCaptionCacheForTests,
} from './captionUserImages.ts'
import {
  USER_IMAGE_CAPTION_HEADING,
  USER_IMAGES_OMITTED_NOTE,
} from './messageContent.ts'

const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

afterEach(() => {
  resetCaptionCacheForTests()
})

function splitSettings(): ApiSettings {
  const official = createOfficialProvider(['qwen-vl'])
  const byok = createByokProvider({
    apiKey: 'sk-test',
    models: ['deepseek-v4-flash'],
  })
  const textRef = { providerId: byok.id, modelId: 'deepseek-v4-flash' }
  const visRef = {
    providerId: POCKET_OFFICIAL_PROVIDER_ID,
    modelId: 'qwen-vl',
  }
  const text = Object.fromEntries(TEXT_EFFORT_TIERS.map((tier) => [tier, textRef]))
  const visual = Object.fromEntries(
    TEXT_EFFORT_TIERS.map((tier) => [tier, visRef]),
  )
  return {
    providers: [official, byok],
    effortBindings: {
      turbo: textRef,
      standard: textRef,
      siege: textRef,
      uncapped: textRef,
    },
    configSets: {
      local: {
        name: '本地默认',
        isDefault: true,
        bindings: {
          text,
          visual_understanding: visual,
        },
      },
    },
    model: 'deepseek-v4-flash',
    aiTransport: 'byok',
    baseUrl: byok.baseUrl || '',
    apiKey: byok.apiKey || '',
  }
}

describe('foldUserImagesForNonVision', () => {
  it('captions via the visual slot and drops image_url', async () => {
    const messages = [
      {
        role: 'user' as const,
        content: [
          { type: 'text' as const, text: '看图' },
          { type: 'image_url' as const, image_url: { url: TINY_PNG } },
        ],
      },
    ]
    let called = 0
    const out = await foldUserImagesForNonVision({
      messages,
      settings: splitSettings(),
      completeVision: async () => {
        called += 1
        return '一只杯子'
      },
    })
    assert.equal(called, 1)
    assert.equal(typeof out[0]?.content, 'string')
    assert.match(String(out[0]?.content), /看图/)
    assert.match(String(out[0]?.content), new RegExp(USER_IMAGE_CAPTION_HEADING))
    assert.match(String(out[0]?.content), /一只杯子/)
    assert.doesNotMatch(String(out[0]?.content), /image_url/)
  })

  it('does not send on-device dialogue images to official visual', async () => {
    const settings = splitSettings()
    settings.aiTransport = 'ondevice'
    settings.capability = 'slm'
    let called = 0
    const out = await foldUserImagesForNonVision({
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: '看图' },
            { type: 'image_url', image_url: { url: TINY_PNG } },
          ],
        },
      ],
      settings,
      completeVision: async () => {
        called += 1
        return '不应调用'
      },
    })
    assert.equal(called, 0)
    assert.match(String(out[0]?.content), new RegExp(USER_IMAGES_OMITTED_NOTE))
  })

  it('does not keep image payloads as caption-cache keys', () => {
    const src = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), 'captionUserImages.ts'),
      'utf8',
    )
    assert.match(src, /CAPTION_CACHE_LIMIT/)
    assert.match(src, /rememberCaption/)
    assert.doesNotMatch(src, /urls\.join\(/)
  })
})
