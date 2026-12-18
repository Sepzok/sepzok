/** Background Studio jobs. Slow tools return an id; the next turn sees the result. */

export const MAX_OWNER_JOBS = 2

export const BACKGROUND_JOB_TOOLS = new Set([
  'check_preview',
  'run_tests',
  'ensure_asset_module',
  'ensure_art_media',
  'fetch_web_page',
  'sprite_build',
  'explore_readonly',
])

/** Per-tool wait caps while a background job is still running. */
export const BACKGROUND_JOB_TIMEOUT_MS: Record<string, number> = {
  check_preview: 60_000,
  run_tests: 60_000,
  ensure_asset_module: 5 * 60_000,
  ensure_art_media: 5 * 60_000,
  fetch_web_page: 90_000,
  sprite_build: 3 * 60_000,
  explore_readonly: 2 * 60_000,
}

export const DEFAULT_BACKGROUND_JOB_TIMEOUT_MS = 90_000

export type AgentJobStatus = 'running' | 'done' | 'cancelled'

export type AgentJobResult = {
  content: string
  isError?: boolean
  /** data:image/* URLs from tools like run_tests (kept for the next LLM turn). */
  images?: string[]
}

export type AgentJob = {
  id: string
  ownerId: string
  name: string
  status: AgentJobStatus
  startedAt: number
  result?: AgentJobResult
}

export type FileIndexRow = { path: string; chars: number }

export function isBackgroundJobTool(name: string): boolean {
  return BACKGROUND_JOB_TOOLS.has(name)
}

export function backgroundJobTimeoutMs(name: string): number {
  return BACKGROUND_JOB_TIMEOUT_MS[name] ?? DEFAULT_BACKGROUND_JOB_TIMEOUT_MS
}

export function jobTimedOutMessage(name: string): string {
  return `后台任务超时（${name}）。已中止等待；请缩小范围或稍后再试。`
}

/** Path index only — never file bodies. */
export function fileIndexForJob(files: Record<string, string>): FileIndexRow[] {
  return Object.keys(files)
    .sort()
    .map((path) => ({ path, chars: files[path]?.length ?? 0 }))
}

export function formatJobStarted(name: string, id: string): string {
  return `已开始 ${name}（id ${id}）。完成后下一回合会收到结果。`
}

export function formatJobsDoneUserContent(jobs: AgentJob[]): string {
  return jobs
    .map((job) => {
      const body = job.result?.content?.trim() || '（无正文）'
      const flag = job.result?.isError ? '失败' : '完成'
      return `【任务${flag} ${job.name} id=${job.id}】\n${body}`
    })
    .join('\n\n')
}

export function jobPayloadHasFileBody(
  payload: unknown,
  fixtureBody: string,
): boolean {
  return JSON.stringify(payload ?? {}).includes(fixtureBody)
}

type Running = {
  job: AgentJob
  done: Promise<void>
}

export class AgentJobBoard {
  private seq = 0
  private readonly running = new Map<string, Running>()
  private readonly completed: AgentJob[] = []
  private aborted = false
  private readonly ownerId: string

  constructor(ownerId: string) {
    this.ownerId = ownerId
  }

  activeCount(): number {
    return [...this.running.values()].filter((row) => row.job.status === 'running')
      .length
  }

  tryStart(
    name: string,
    run: () => Promise<AgentJobResult>,
  ): { ok: true; id: string; content: string } | { ok: false; content: string } {
    if (this.aborted) {
      return { ok: false, content: '任务已取消。' }
    }
    if (this.activeCount() >= MAX_OWNER_JOBS) {
      return {
        ok: false,
        content: `同时最多 ${MAX_OWNER_JOBS} 个后台任务。请等上一件完成。`,
      }
    }
    this.seq += 1
    const id = `job_${this.seq}`
    const job: AgentJob = {
      id,
      ownerId: this.ownerId,
      name,
      status: 'running',
      startedAt: Date.now(),
    }
    const done = Promise.resolve()
      .then(run)
      .then((result) => {
        // Timed-out / cancelled jobs already left the board — ignore late results.
        if (job.status !== 'running' || this.aborted) return
        job.status = 'done'
        job.result = result
        this.completed.push(job)
      })
      .catch((err: unknown) => {
        if (job.status !== 'running' || this.aborted) return
        job.status = 'done'
        job.result = {
          content: err instanceof Error ? err.message : String(err),
          isError: true,
        }
        this.completed.push(job)
      })
      .finally(() => {
        this.running.delete(id)
      })
    this.running.set(id, { job, done })
    return { ok: true, id, content: formatJobStarted(name, id) }
  }

  /** Mark overdue running jobs as failed so the loop can surface them. */
  failOverdue(now = Date.now()): AgentJob[] {
    const failed: AgentJob[] = []
    for (const row of [...this.running.values()]) {
      const job = row.job
      if (job.status !== 'running') continue
      if (now - job.startedAt < backgroundJobTimeoutMs(job.name)) continue
      job.status = 'done'
      job.result = {
        content: jobTimedOutMessage(job.name),
        isError: true,
      }
      this.completed.push(job)
      this.running.delete(job.id)
      failed.push(job)
    }
    return failed
  }

  async waitAndTakeCompleted(signal?: AbortSignal): Promise<AgentJob[]> {
    if (signal?.aborted) {
      this.cancelAll()
      return []
    }
    this.failOverdue()
    const pending = [...this.running.values()]
    if (pending.length) {
      const remainingMs = Math.min(
        ...pending.map((row) =>
          Math.max(
            0,
            backgroundJobTimeoutMs(row.job.name) - (Date.now() - row.job.startedAt),
          ),
        ),
      )
      await new Promise<void>((resolve) => {
        let settled = false
        const finish = () => {
          if (settled) return
          settled = true
          signal?.removeEventListener('abort', finish)
          clearTimeout(timer)
          resolve()
        }
        signal?.addEventListener('abort', finish)
        // Unblock when any job finishes, or when the soonest timeout fires.
        for (const row of pending) {
          void row.done.then(finish, finish)
        }
        const timer = setTimeout(finish, remainingMs + 1)
      })
      this.failOverdue()
    }
    if (signal?.aborted) this.cancelAll()
    const out = this.completed.splice(0, this.completed.length)
    return out.filter((job) => job.status === 'done')
  }

  cancelAll(): void {
    this.aborted = true
    for (const row of this.running.values()) {
      row.job.status = 'cancelled'
    }
    this.completed.length = 0
  }
}
