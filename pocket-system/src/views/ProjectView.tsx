import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '../components/Button'
import { PageBackButton } from '../components/PageBackButton'
import { BaseChatPage } from '../components/BaseChatPage'
import { AgentCompanionChrome } from '../components/AgentCompanionChrome'
import { ChatBubble } from '../components/chat/ChatBubble'
import { ChatBubbleFeedbackRow } from '../components/chat/ChatBubbleFeedbackRow'
import {
  requestReplyDislikeFeedback,
  requestReplyReportFeedback,
} from '../lib/diagnostics/replyFeedback'
import { sendReplyHelpful } from '../lib/diagnostics/replyReaction'
import {
  chatBubbleStampText,
  useChatBubbleStamp,
} from '../components/chat/ChatBubbleStamp'
import { loadSettings } from '../lib/settings'
import { getLocale } from '../lib/i18n/runtime'
import { useT } from '../lib/i18n/react'
import {
  getProjectSessionState,
  pickProjectDirectory,
  bindMemoryProjectForTests,
  codingPackOrThrow,
  restoreAndroidProjectSessionIfNeeded,
  subscribeProjectSession,
} from '../lib/studio/projectSession.ts'
import { runCodingAgent } from '../lib/agent/runners/coding.ts'
import {
  formatToolEndMessage,
  formatToolStartMessage,
} from '../lib/agent/toolNarrative.ts'
import { executeTool } from '../lib/agent/tools.ts'
import { createWorkspace } from '../lib/agent/tools/workspace.ts'
import {
  getProjectRootLabel,
  projectRead,
} from '../lib/agent/projectFs.ts'
import type { ChatMessage } from '../types'
import type { AgentEvent } from '../lib/agent/kernel/types.ts'

type ProjectChatRow = {
  kind: 'chat'
  role: 'user' | 'assistant'
  content: string
}
type ToolBubble = {
  kind: 'tool'
  phase: 'start' | 'end'
  toolName: string
  narrative: string
  detail: string
  isError?: boolean
}
type Bubble = ProjectChatRow | ToolBubble

const TOOL_DETAIL_CAP = 1600

function capDetail(detail: string): string {
  if (detail.length <= TOOL_DETAIL_CAP) return detail
  return `${detail.slice(0, TOOL_DETAIL_CAP)}\n…`
}

function toolBubblesFromEvent(ev: AgentEvent): ToolBubble[] {
  if (ev.type === 'tool_start') {
    const bubble = formatToolStartMessage(ev.toolName, ev.toolArgs)
    return [
      {
        kind: 'tool',
        phase: 'start',
        toolName: ev.toolName || 'tool',
        narrative: bubble.narrative,
        detail: bubble.detail,
      },
    ]
  }
  if (ev.type === 'tool_end') {
    const bubble = formatToolEndMessage(
      ev.toolName,
      ev.toolResult,
      ev.isError,
      ev.toolArgs,
    )
    return [
      {
        kind: 'tool',
        phase: 'end',
        toolName: ev.toolName || 'tool',
        narrative: bubble.narrative,
        detail: capDetail(bubble.detail),
        isError: ev.isError,
      },
    ]
  }
  return []
}

/**
 * 项目 coding surface: pick a folder root, then chat with official.coding.
 * No create-plan chrome.
 */
export function ProjectView({ onBack }: { onBack: () => void }) {
  const translate = useT()
  const stamp = useChatBubbleStamp()
  const [rootLabel, setRootLabel] = useState(
    () => getProjectSessionState().rootLabel,
  )
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [input, setInput] = useState('')
  const [bubbles, setBubbles] = useState<Bubble[]>([])
  const historyRef = useRef<ChatMessage[]>([])
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    restoreAndroidProjectSessionIfNeeded()
    setRootLabel(getProjectSessionState().rootLabel)
    return subscribeProjectSession(() => {
      setRootLabel(getProjectSessionState().rootLabel)
      setError('')
    })
  }, [])

  const appendToolFromCall = useCallback(
    (phase: 'start' | 'end', toolName: string, args: string, result?: string, isError?: boolean) => {
      const bubble =
        phase === 'start'
          ? formatToolStartMessage(toolName, args)
          : formatToolEndMessage(toolName, result, isError, args)
      setBubbles((prev) => [
        ...prev,
        {
          kind: 'tool',
          phase,
          toolName,
          narrative: bubble.narrative,
          detail: phase === 'end' ? capDetail(bubble.detail) : bubble.detail,
          isError,
        },
      ])
    },
    [],
  )

  const demoProjectEditAndRun = useCallback(async () => {
    const label = getProjectRootLabel()
    if (!label) {
      throw new Error('demoProjectEditAndRun: no project root')
    }
    const locale = getLocale()
    const userText =
      locale === 'en'
        ? 'Write notes/hello.txt and run echo hello-from-project'
        : '写 notes/hello.txt，再跑 echo hello-from-project'
    const path = 'notes/hello.txt'
    const contents = 'hello from project\n'
    const command = 'echo hello-from-project'
    const writeArgs = JSON.stringify({ path, contents })
    const runArgs = JSON.stringify({ command })

    setError('')
    setBubbles((prev) => [...prev, { kind: 'chat', role: 'user', content: userText }])

    const workspace = createWorkspace(
      {},
      { name: label, description: '', entry: 'index.html', studioMode: 'app' },
      { projectRootLabel: label },
    )

    appendToolFromCall('start', 'write_file', writeArgs)
    const writeRes = await executeTool(workspace, {
      id: 'demo-write',
      name: 'write_file',
      arguments: writeArgs,
    })
    appendToolFromCall(
      'end',
      'write_file',
      writeArgs,
      writeRes.content,
      writeRes.isError,
    )
    if (writeRes.isError) {
      throw new Error(writeRes.content || 'write_file failed')
    }

    appendToolFromCall('start', 'run_command', runArgs)
    const runRes = await executeTool(workspace, {
      id: 'demo-run',
      name: 'run_command',
      arguments: runArgs,
    })
    appendToolFromCall(
      'end',
      'run_command',
      runArgs,
      runRes.content,
      runRes.isError,
    )
    if (runRes.isError) {
      throw new Error(runRes.content || 'run_command failed')
    }

    const landed = await projectRead(path)
    const summary = translate('chrome.project.wroteAndRan', { path, command })
    setBubbles((prev) => [
      ...prev,
      { kind: 'chat', role: 'assistant', content: summary },
    ])
    return {
      path,
      contents: landed,
      stdout: 'hello-from-project',
      toolResult: runRes.content,
    }
  }, [appendToolFromCall, translate])

  useEffect(() => {
    const bind = (label: string, files?: Record<string, string>) => {
      bindMemoryProjectForTests(label, files)
    }
    const w = window as Window & {
      __zaogetHostProbe?: {
        bindMemoryProject?: (label: string, files?: Record<string, string>) => void
        demoProjectEditAndRun?: () => Promise<{
          path: string
          contents: string
          stdout: string
          toolResult: string
        }>
      }
      __sepzokHostProbe?: {
        bindMemoryProject?: (label: string, files?: Record<string, string>) => void
        demoProjectEditAndRun?: () => Promise<{
          path: string
          contents: string
          stdout: string
          toolResult: string
        }>
      }
    }
    if (!w.__zaogetHostProbe) w.__zaogetHostProbe = {}
    if (!w.__sepzokHostProbe) w.__sepzokHostProbe = {}
    w.__zaogetHostProbe.bindMemoryProject = bind
    w.__zaogetHostProbe.demoProjectEditAndRun = demoProjectEditAndRun
    w.__sepzokHostProbe.bindMemoryProject = bind
    w.__sepzokHostProbe.demoProjectEditAndRun = demoProjectEditAndRun
    return () => {
      if (w.__zaogetHostProbe) {
        delete w.__zaogetHostProbe.bindMemoryProject
        delete w.__zaogetHostProbe.demoProjectEditAndRun
      }
      if (w.__sepzokHostProbe) {
        delete w.__sepzokHostProbe.bindMemoryProject
        delete w.__sepzokHostProbe.demoProjectEditAndRun
      }
    }
  }, [demoProjectEditAndRun])

  const pick = useCallback(async () => {
    setError('')
    try {
      const state = await pickProjectDirectory()
      setRootLabel(state.rootLabel)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [])

  const send = useCallback(
    async (prompt: string) => {
      const text = prompt.trim()
      if (!text || busy) return
      if (!getProjectSessionState().rootLabel) {
        setError(translate('chrome.project.needRoot'))
        return
      }
      setBusy(true)
      setError('')
      setInput('')
      setBubbles((prev) => [...prev, { kind: 'chat', role: 'user', content: text }])
      const ac = new AbortController()
      abortRef.current = ac
      let assistant = ''
      const onEvent = (ev: AgentEvent) => {
        const tools = toolBubblesFromEvent(ev)
        if (tools.length) {
          setBubbles((prev) => [...prev, ...tools])
        }
        const chunk =
          (ev.type === 'text' ||
            (ev.type === 'llm_live' && ev.liveKind === 'text')) &&
          typeof ev.text === 'string'
            ? ev.text
            : ''
        if (!chunk) return
        assistant += chunk
        setBubbles((prev) => {
          const next = [...prev]
          const last = next[next.length - 1]
          if (last?.kind === 'chat' && last.role === 'assistant') {
            next[next.length - 1] = {
              kind: 'chat',
              role: 'assistant',
              content: assistant,
            }
          } else {
            next.push({ kind: 'chat', role: 'assistant', content: assistant })
          }
          return next
        })
      }
      try {
        codingPackOrThrow()
        const result = await runCodingAgent({
          settings: loadSettings(),
          userPrompt: text,
          history: historyRef.current,
          files: {},
          meta: {
            name: rootLabel || translate('chrome.project.defaultName'),
            description: '',
            entry: 'index.html',
            studioMode: 'app',
          },
          signal: ac.signal,
          onEvent,
        })
        const finalText =
          assistant.trim() ||
          result.assistantSummary.trim() ||
          translate('chrome.project.runDone')
        const now = Date.now()
        historyRef.current = [
          ...historyRef.current,
          {
            id: `u-${now}`,
            role: 'user',
            content: text,
            createdAt: now,
          },
          {
            id: `a-${now}`,
            role: 'assistant',
            content: finalText,
            createdAt: now + 1,
          },
        ]
        setBubbles((prev) => {
          const next = [...prev]
          const last = next[next.length - 1]
          if (last?.kind === 'chat' && last.role === 'assistant') {
            next[next.length - 1] = {
              kind: 'chat',
              role: 'assistant',
              content: finalText,
            }
          } else {
            next.push({ kind: 'chat', role: 'assistant', content: finalText })
          }
          return next
        })
      } catch (err) {
        if (!ac.signal.aborted) {
          setError(err instanceof Error ? err.message : String(err))
        }
      } finally {
        setBusy(false)
        abortRef.current = null
      }
    },
    [busy, rootLabel, translate],
  )

  return (
    <div className="page project-page" data-testid="project-view">
      <header className="page-header">
        <PageBackButton onClick={onBack} />
        <h1 className="page-title">{translate('chrome.dock.project')}</h1>
        {rootLabel ? (
          <Button size="sm" variant="ghost" onClick={() => void pick()}>
            {translate('chrome.project.changeRoot')}
          </Button>
        ) : (
          <span />
        )}
      </header>

      {!rootLabel ? (
        <div className="project-empty" data-testid="project-empty">
          <p>{translate('chrome.project.empty')}</p>
          <Button onClick={() => void pick()}>
            {translate('chrome.project.pickRoot')}
          </Button>
          {error ? (
            <p className="field-error" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      ) : (
        <BaseChatPage
          testId="project-session"
          className="project-session"
          companion={
            <AgentCompanionChrome
              commandPlacement="toolbar"
              onRunCommand={(prompt) => void send(prompt)}
            />
          }
          head={
            <p className="field-hint" data-testid="project-root-label">
              {translate('chrome.project.rootLabel', { name: rootLabel })}
            </p>
          }
          foot={
            <>
              {error ? (
                <p className="field-error" role="alert">
                  {error}
                </p>
              ) : null}
              <form
                className="project-composer"
                onSubmit={(ev) => {
                  ev.preventDefault()
                  void send(input)
                }}
              >
                <textarea
                  value={input}
                  onChange={(ev) => setInput(ev.target.value)}
                  placeholder={translate('chrome.project.composerPlaceholder')}
                  rows={2}
                  disabled={busy}
                  data-testid="project-composer"
                />
                <Button type="submit" disabled={busy || !input.trim()}>
                  {busy
                    ? translate('chrome.project.running')
                    : translate('chrome.project.send')}
                </Button>
              </form>
            </>
          }
        >
          <div
            className="project-chat chat-list"
            data-testid="project-chat"
            data-speak-rewrite="0"
          >
            {bubbles.map((b, i) => {
              if (b.kind === 'chat') {
                const asMessage: ChatMessage = {
                  id: `project-chat-${i}`,
                  role: b.role,
                  content: b.content,
                  createdAt: 0,
                  kind: 'chat',
                }
                return (
                  <ChatBubble
                    key={`${b.role}-${i}`}
                    message={asMessage}
                    body={b.content}
                    markdown={b.role !== 'user'}
                    fold={false}
                    stampText={chatBubbleStampText(asMessage)}
                    stampOpen={stamp.isOpen(asMessage.id)}
                    onBubbleClick={(event) =>
                      stamp.onBubbleClick(asMessage.id, event)
                    }
                    aigc={b.role !== 'user'}
                    footer={
                      b.role !== 'user' && stamp.isOpen(asMessage.id) ? (
                        <ChatBubbleFeedbackRow
                          copyText={b.content}
                          onHelpful={() =>
                            sendReplyHelpful({ reply: b.content, surface: 'project' })
                          }
                          onDislike={() => requestReplyDislikeFeedback({ reply: b.content })}
                          onReport={() => requestReplyReportFeedback({ reply: b.content })}
                        />
                      ) : null
                    }
                  />
                )
              }
              return (
                <div
                  key={`tool-${b.toolName}-${b.phase}-${i}`}
                  className={`bubble bubble-assistant bubble-tool${b.isError ? ' bubble-tool-err' : ' bubble-tool-ok'}`}
                  data-testid={
                    b.phase === 'end'
                      ? 'project-tool-end'
                      : 'project-tool-start'
                  }
                  data-tool={b.toolName}
                  data-phase={b.phase}
                >
                  <div className="bubble-body project-tool-narrative">
                    {b.narrative}
                  </div>
                  {b.phase === 'end' && b.detail ? (
                    <pre
                      className="project-tool-detail"
                      data-testid="project-tool-detail"
                    >
                      {b.detail}
                    </pre>
                  ) : null}
                </div>
              )
            })}
          </div>
        </BaseChatPage>
      )}
    </div>
  )
}
