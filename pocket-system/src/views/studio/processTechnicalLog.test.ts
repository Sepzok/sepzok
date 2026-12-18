import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import {
  latestAssistantMarqueeSource,
  technicalLogMarqueeText,
} from './processTechnicalLog.ts'

const here = dirname(fileURLToPath(import.meta.url))

describe('processTechnicalLog', () => {
  it('busy uses plan live bar text over idle line', () => {
    const out = technicalLogMarqueeText({
      busy: true,
      liveLine: 'Writing index.html',
      liveKind: 'tool',
      waitText: 'Thinking',
      stickyLast: '',
      idleLine: 'Previous assistant line',
      emptyLine: 'Empty hint',
    })
    assert.equal(out, 'Writing index.html')
  })

  it('busy with empty live and sticky returns wait text', () => {
    const out = technicalLogMarqueeText({
      busy: true,
      liveLine: '',
      liveKind: 'thinking',
      waitText: 'Thinking',
      stickyLast: '',
      idleLine: 'Idle line',
      emptyLine: 'Empty hint',
    })
    assert.equal(out, 'Thinking')
  })

  it('idle prefers idle line over wait text', () => {
    const out = technicalLogMarqueeText({
      busy: false,
      liveLine: '',
      liveKind: '',
      waitText: 'Thinking',
      stickyLast: '',
      idleLine: '  Last reply line  ',
      emptyLine: 'Empty hint',
    })
    assert.equal(out, 'Last reply line')
  })

  it('idle with no idle line returns emptyLine not waitText', () => {
    const out = technicalLogMarqueeText({
      busy: false,
      liveLine: '',
      liveKind: '',
      waitText: 'Thinking',
      stickyLast: '',
      idleLine: '',
      emptyLine: '  Empty hint  ',
    })
    assert.equal(out, 'Empty hint')
  })

  it('latestAssistantMarqueeSource skips trailing plan and thinking', () => {
    const messages = [
      { role: 'assistant', kind: 'chat', content: 'Line one\nLine two' },
      { role: 'assistant', kind: 'thinking', content: 'hidden think' },
      { role: 'assistant', kind: 'plan', content: 'plan card' },
    ]
    assert.equal(latestAssistantMarqueeSource(messages), 'Line two')
  })

  it('latestAssistantMarqueeSource skips a blank assistant tail', () => {
    const messages = [
      { role: 'assistant', kind: 'chat', content: 'Kept line' },
      { role: 'assistant', kind: 'chat', content: '   \n' },
    ]
    assert.equal(latestAssistantMarqueeSource(messages), 'Kept line')
  })

  it('latestAssistantMarqueeSource does not pick trailing user over assistant', () => {
    const messages = [
      { role: 'assistant', kind: 'chat', content: 'Assistant tail' },
      { role: 'user', kind: 'chat', content: 'User last' },
    ]
    assert.equal(latestAssistantMarqueeSource(messages), 'Assistant tail')
  })
})

describe('StudioProcessTechnicalLog wiring', () => {
  const component = readFileSync(
    join(here, 'StudioProcessTechnicalLog.tsx'),
    'utf8',
  )
  const sheet = readFileSync(join(here, 'StudioCreateSheet.tsx'), 'utf8')
  const transcript = readFileSync(join(here, 'StudioImTranscript.tsx'), 'utf8')

  it('uses native details disclosure without busy-controlled open state', () => {
    assert.match(component, /<details/)
    assert.doesNotMatch(component, /\bopen=/)
    assert.doesNotMatch(component, /\bopen\s*\}/)
    assert.match(component, /data-testid="create-process-technical"/)
    assert.match(component, /ProcessLiveLine/)
    assert.match(component, /studio\.createIm\.expandMessage/)
    assert.match(component, /studio\.createIm\.collapseMessage/)
    assert.doesNotMatch(component, /chatBusy\s*&&\s*open/)
    assert.doesNotMatch(component, /setOpen\s*\(\s*true\s*\)/)
    assert.equal((component.match(/<summary/g) ?? []).length, 1)
    assert.doesNotMatch(component, /<button/)
    assert.doesNotMatch(component, /display:\s*flex/)
    assert.doesNotMatch(component, /display:\s*grid/)
  })

  it('keeps the conversation list outside the disclosure', () => {
    assert.doesNotMatch(sheet, /StudioProcessTechnicalLog/)
    assert.match(sheet, /className="studio-create-process-scroll"/)
    assert.match(sheet, /studio-create-process-scroll[\s\S]*\{children\}/)
    const runningAt = transcript.indexOf('if (running && canOpen)')
    const logAt = transcript.indexOf('<StudioProcessTechnicalLog')
    assert.ok(runningAt >= 0 && logAt > runningAt)
    const finishedAt = transcript.indexOf('studio-im-process-lead')
    assert.ok(finishedAt > logAt)
    assert.doesNotMatch(
      transcript.slice(finishedAt),
      /StudioProcessTechnicalLog/,
    )
  })
})