import { useEffect, useRef, useState } from 'react'
import { resumeUserText, runAgent, type AgentHistoryTurn, type AgentReference } from '../agent/loop.ts'
import type { DrawDoc } from '../doc/types.ts'
import type { DrawHost } from './host.ts'
import { lastUserText, loadThread, saveThread, visibleHistory, type ThreadMsg } from './thread.ts'

const PREVIEW_MAX = 280

function previewText(text: string): { preview: string; clamp: boolean } {
  if (text.length <= PREVIEW_MAX) return { preview: text, clamp: false }
  return { preview: `${text.slice(0, PREVIEW_MAX).trimEnd()}…`, clamp: true }
}

function formatClock(at?: number): string {
  return new Date(at || Date.now()).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
}

export function AiBar({
  host,
  doc,
  onDoc,
  sheetOpen,
  onOpenSheet,
}: {
  host: DrawHost
  doc: DrawDoc
  onDoc: (doc: DrawDoc) => void
  onToast?: (text: string) => void
  sheetOpen: boolean
  onOpenSheet?: () => void
}) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [thread, setThread] = useState<ThreadMsg[]>(() => loadThread(doc))
  const logRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const lastPrompt = useRef('')
  const lastRef = useRef<AgentReference | undefined>(undefined)
  const [attached, setAttached] = useState(false)

  useEffect(() => {
    setThread(loadThread(doc))
  }, [doc.kind, doc.name, doc.width, doc.height])

  useEffect(() => {
    saveThread(doc, thread)
  }, [doc, thread])

  useEffect(() => {
    const el = logRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [thread, sheetOpen])

  async function send(prompt = text.trim(), resume = false) {
    if (!prompt || busy) return
    lastPrompt.current = prompt
    onOpenSheet?.()
    setBusy(true)
    setText('')
    const kept = thread.filter((row) => !row.retry && !row.live)
    const nextThread: ThreadMsg[] = resume
      ? kept
      : [...kept, { role: 'user', text: prompt, at: Date.now() }]
    setThread([...nextThread, { role: 'assistant', text: '正在改…', live: true }])
    try {
      const history: AgentHistoryTurn[] = visibleHistory(kept)
      const next = await runAgent({
        text: resume ? resumeUserText(prompt) : prompt,
        doc,
        chat: host.chatCompletions,
        mode: 'auto',
        history,
        resume,
        attachPreview: Boolean(host.visionReady && (host.chatCompletions || host.llmReady)),
        reference: lastRef.current,
        onEvent: (e) => {
          if (e.kind === 'assistant') {
            setThread((cur) => [...cur.filter((row) => !row.live), { role: 'assistant', text: e.text, at: Date.now() }])
          }
          if (e.kind === 'error') {
            setThread((cur) => [...cur.filter((row) => !row.live), { role: 'assistant', text: e.text, at: Date.now(), retry: true }])
          }
          if (e.kind === 'continue') {
            setThread((cur) => [...cur.filter((row) => !row.live), { role: 'assistant', text: e.text, at: Date.now(), resume: true }])
          }
        },
      })
      onDoc(next)
    } catch {
      setThread((cur) => {
        const base = cur.filter((row) => !row.live)
        if (base.some((row) => row.retry)) return base
        return [...nextThread, { role: 'assistant', text: '修改失败。', at: Date.now(), retry: true }]
      })
    } finally {
      setThread((cur) => cur.filter((row) => !row.live))
      setBusy(false)
    }
  }

  return (
    <div className="draw-ai">
      {sheetOpen ? (
        <div className="draw-sheet" role="log" aria-label="对话">
          <div className="draw-log" ref={logRef}>
            {thread.length === 0 ? <p className="draw-empty">说说要改什么</p> : null}
            {thread.map((row, i) => {
              const { preview, clamp } = previewText(row.text)
              return (
                <div
                  key={`${row.role}-${i}`}
                  className={`draw-bubble draw-bubble-${row.role}${row.live ? ' is-live' : ''}`}
                >
                  <div className="bubble-meta">
                    {row.role === 'user' ? '你' : '助手'}
                    {row.at ? ` · ${formatClock(row.at)}` : ''}
                  </div>
                  <p className={clamp ? 'bubble-body is-clamp' : 'bubble-body'}>{preview}</p>
                  {row.retry ? (
                    <button type="button" className="draw-btn" disabled={busy} onClick={() => void send(lastPrompt.current)}>
                      再试一次
                    </button>
                  ) : null}
                  {row.resume ? (
                    <button
                      type="button"
                      className="draw-btn"
                      disabled={busy}
                      onClick={() => void send(lastUserText(thread, lastPrompt.current), true)}
                    >
                      继续
                    </button>
                  ) : null}
                </div>
              )
            })}
          </div>
        </div>
      ) : null}
      <div className="draw-compose">
        <input
          ref={fileRef}
          className="draw-file"
          type="file"
          accept="image/*"
          aria-hidden="true"
          tabIndex={-1}
          onChange={(ev) => {
            const file = ev.currentTarget.files?.[0]
            ev.currentTarget.value = ''
            if (!file) return
            void readAttach(file)
              .then((ref) => {
                lastRef.current = ref
                setAttached(true)
              })
              .catch(() => {
                lastRef.current = undefined
                setAttached(false)
              })
          }}
        />
        <button
          type="button"
          className="draw-btn"
          disabled={busy}
          aria-pressed={attached}
          onClick={() => fileRef.current?.click()}
        >
          {attached ? '已附图' : '附图'}
        </button>
        <input
          className="draw-input"
          value={text}
          disabled={busy}
          placeholder="说说要改什么"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              void send()
            }
          }}
        />
        <button type="button" className="draw-btn draw-btn-primary" disabled={busy || !text.trim()} onClick={() => void send()}>
          {busy ? '…' : '发送'}
        </button>
      </div>
    </div>
  )
}

async function readAttach(file: File): Promise<AgentReference> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('读不了这张图'))
    reader.readAsDataURL(file)
  })
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('参考图打不开'))
    image.src = dataUrl
  })
  const canvas = document.createElement('canvas')
  canvas.width = img.naturalWidth || img.width
  canvas.height = img.naturalHeight || img.height
  if (canvas.width < 4 || canvas.height < 4) throw new Error('参考图太小')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('参考图打不开')
  ctx.drawImage(img, 0, 0)
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
  return { rgba: image.data, width: canvas.width, height: canvas.height, dataUrl }
}
