/** One finished stretch of a light-app chat, named by its first message time. */
export type ChatSegmentRecord = {
  startedAt: number
  endedAt: number
  count: number
  firstLine: string
  harnessSessionId?: string
}

/** Facts the next model turn needs after a segment cut. Not a transcript. */
export type PendingSegmentSeed = {
  lastUser: string
  lastAssistant: string
  taskBrief: string | null
}

export type ChatSegmentIndexRow = {
  startedAt: number
  firstLine: string
}
