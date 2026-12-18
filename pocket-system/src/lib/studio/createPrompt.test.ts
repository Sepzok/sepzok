import assert from 'node:assert/strict'
import { before, describe, it } from 'node:test'
import { AIGC_TEST_PROVIDER_CODE, setAigcProviderCodeForTests } from '../aigcLabel.ts'

before(() => setAigcProviderCodeForTests(AIGC_TEST_PROVIDER_CODE))
import { createEmptyApp } from '../db.ts'
import { packageToApp, toPackage } from '../exportImport.ts'
import type { ChatMessage, PocketApp } from '../../types.ts'
import {
  CREATE_PROMPT_MAX_CHARS,
  applyCreatePromptOnCommit,
  normalizeCreatePrompt,
  resolveCreatePrompt,
  shouldCaptureCreatePrompt,
  stampCreatePrompt,
  stripCreatePrefsTail,
} from './createPrompt.ts'

function msg(
  role: ChatMessage['role'],
  content: string,
  kind?: ChatMessage['kind'],
): ChatMessage {
  return { id: `m-${role}`, role, content, createdAt: 1, kind }
}

function app(partial: Partial<PocketApp> = {}): PocketApp {
  const now = 1
  return {
    id: 'app-1',
    name: '计时',
    description: '',
    files: { 'index.html': '<html></html>' },
    entry: 'index.html',
    messages: [],
    createdAt: now,
    updatedAt: now,
    role: 'app',
    ...partial,
  }
}

describe('stripCreatePrefsTail', () => {
  it('drops the host prefs block and keeps the user sentence', () => {
    assert.equal(
      stripCreatePrefsTail('做个番茄钟\n\n【制作偏好】\n按这些偏好写第一版'),
      '做个番茄钟',
    )
    assert.equal(
      stripCreatePrefsTail(
        'Make a timer\n\n[Making preferences]\nWrite the first version',
      ),
      'Make a timer',
    )
  })

  it('leaves a prompt without the marker alone', () => {
    assert.equal(stripCreatePrefsTail('做个番茄钟'), '做个番茄钟')
  })
})

describe('normalizeCreatePrompt', () => {
  it('rejects blank and clips long text', () => {
    assert.equal(normalizeCreatePrompt('   '), undefined)
    assert.equal(normalizeCreatePrompt(1), undefined)
    const clipped = normalizeCreatePrompt('啊'.repeat(CREATE_PROMPT_MAX_CHARS + 20))
    assert.equal(clipped?.length, CREATE_PROMPT_MAX_CHARS)
  })
})

describe('resolveCreatePrompt', () => {
  it('prefers the stored field over later chat', () => {
    assert.equal(
      resolveCreatePrompt(
        app({
          createPrompt: '做个番茄钟',
          messages: [msg('user', '再加暂停')],
        }),
      ),
      '做个番茄钟',
    )
  })

  it('falls back to the first user chat on a user-made app', () => {
    assert.equal(
      resolveCreatePrompt(
        app({
          messages: [
            msg('assistant', '好', 'assistant'),
            msg('user', '做个记账本\n\n【制作偏好】\n- 配色：浅色'),
          ],
        }),
      ),
      '做个记账本',
    )
  })

  it('skips hint turns when resolving the first user chat', () => {
    assert.equal(
      resolveCreatePrompt(
        app({
          messages: [
            msg('assistant', '先下载语音，就能说话', 'hint'),
            msg('user', '记花销', 'chat'),
          ],
        }),
      ),
      '记花销',
    )
  })

  it('prefers plan.md spec over stored create prompt', () => {
    assert.equal(
      resolveCreatePrompt(
        app({
          files: {
            'index.html': '<html></html>',
            'plan.md':
              '---\nname: 记花销\n---\n\n随手记下花销\n\n## 已有能力\n\n- 加一笔\n- 看合计\n',
          },
          createPrompt: '就用这个：随便记',
        }),
      ),
      '记花销\n随手记下花销\n加一笔\n看合计',
    )
  })

  it('prefers app spec text over the stored create prompt', () => {
    assert.equal(
      resolveCreatePrompt(
        app({
          appSpec: {
            name: '负压气球',
            purpose: '按住吸气、松开下沉的小游戏',
            features: ['按住吸气', '松手下落'],
          },
          createPrompt: '就用这个：气球负压收集',
        }),
      ),
      '负压气球\n按住吸气、松开下沉的小游戏\n按住吸气\n松手下落',
    )
  })

  it('does not invent a prompt for official copies', () => {
    assert.equal(
      resolveCreatePrompt(
        app({
          origin: {
            type: 'official-copy',
            templateId: 'demo-ai-chat',
            templateVersion: '1.0.0',
            copiedAt: 1,
          },
          messages: [msg('user', '改成深色')],
        }),
      ),
      null,
    )
  })
})

describe('stampCreatePrompt', () => {
  it('captures the first send on an empty starter', () => {
    const starter = createEmptyApp('新应用')
    const next = stampCreatePrompt(starter, '  做个番茄钟  ')
    assert.equal(next.createPrompt, '做个番茄钟')
    assert.equal(shouldCaptureCreatePrompt(next), false)
    assert.equal(stampCreatePrompt(next, '别的').createPrompt, '做个番茄钟')
  })

  it('commit helper reads the first user sentence already on the app', () => {
    const starter = createEmptyApp('新应用')
    starter.messages = [msg('user', '做个番茄钟')]
    applyCreatePromptOnCommit(starter)
    assert.equal(starter.createPrompt, '做个番茄钟')
  })

  it('skips once the app already has files or a user turn', () => {
    assert.equal(
      stampCreatePrompt(app({ files: { 'index.html': '<main>hi</main>' } }), '做').createPrompt,
      undefined,
    )
    const starter = createEmptyApp('新应用')
    starter.messages = [msg('user', '先发过')]
    assert.equal(stampCreatePrompt(starter, '再发').createPrompt, undefined)
    const afterIdea = createEmptyApp('新应用')
    afterIdea.messages = [msg('user', '出个点子', 'idea')]
    assert.equal(stampCreatePrompt(afterIdea, '做个提醒').createPrompt, '做个提醒')
  })
})

describe('export createPrompt', () => {
  it('round-trips through the package', () => {
    const starter = stampCreatePrompt(createEmptyApp('新应用'), '做个番茄钟')
    const restored = packageToApp(toPackage(starter))
    assert.equal(restored.createPrompt, '做个番茄钟')
  })

  it('omits createPending and createDraft from the package', () => {
    const starter = createEmptyApp('新应用')
    starter.createPending = true
    starter.createDraft = {
      categoryId: 'finance',
      topicId: null,
      answers: {},
      customs: {},
    }
    const pkg = toPackage(starter)
    assert.equal('createPending' in pkg.app, false)
    assert.equal('createDraft' in pkg.app, false)
    const restored = packageToApp(pkg)
    assert.equal(restored.createPending, undefined)
    assert.equal(restored.createDraft, undefined)
  })

  it('round-trips app spec through the package', () => {
    const starter = createEmptyApp('新应用')
    starter.appSpec = {
      name: '负压气球',
      purpose: '按住吸气',
      features: ['按住上浮'],
    }
    const restored = packageToApp(toPackage(starter))
    assert.equal(restored.appSpec?.name, '负压气球')
    assert.deepEqual(restored.appSpec?.features, ['按住上浮'])
    assert.doesNotMatch(JSON.stringify(restored.appSpec), /write_file/)
  })
})
