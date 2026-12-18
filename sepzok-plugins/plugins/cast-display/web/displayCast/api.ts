import { PACKAGE_CHUNK_CHARS, PACKAGE_MAX_BYTES } from './room.ts'
import {
  splitXferChunks,
  type XferDirection,
  type XferFileMeta,
  type XferKind,
} from './xfer.ts'

export type DisplayUploadProgress = {
  sentChunks: number
  totalChunks: number
  ratio: number
}

export type DisplayClient = {
  apiBase: string
  request(code: string): Promise<{ requestId: string; matchCode: string }>
  getRequest(requestId: string): Promise<{
    status: string
    matchCode?: string
    claimToken?: string
    message?: string
  }>
  putPackage(input: {
    code: string
    claimToken: string
    packageText: string
    appName?: string
    onProgress?: (progress: DisplayUploadProgress) => void
  }): Promise<{ appName: string }>
  heartbeat(code: string, claimToken: string): Promise<void>
  release(code: string, claimToken: string): Promise<{ claimNonce?: string }>
  getState(
    code: string,
    headers?: Record<string, string>,
  ): Promise<Record<string, unknown>>
  beginXfer(input: {
    code: string
    claimToken?: string
    ownerToken?: string
    kind: XferKind
    direction: XferDirection
    name: string
    appId?: string
    files: XferFileMeta[]
  }): Promise<{ uploadId: string }>
  putXferText(input: {
    code: string
    claimToken?: string
    ownerToken?: string
    uploadId: string
    path: string
    text: string
    onProgress?: (progress: DisplayUploadProgress) => void
  }): Promise<void>
  commitXfer(input: {
    code: string
    claimToken?: string
    ownerToken?: string
    uploadId: string
  }): Promise<void>
  getXferFile(input: {
    code: string
    uploadId: string
    path: string
    ticket?: string
    ownerToken?: string
    claimToken?: string
  }): Promise<string>
  ackXfer(input: {
    code: string
    uploadId: string
    claimToken?: string
    ownerToken?: string
  }): Promise<void>
}

function xferAuth(input: { claimToken?: string; ownerToken?: string }): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (input.claimToken) headers['X-Sepzok-Display-Claim'] = input.claimToken
  if (input.ownerToken) headers['X-Sepzok-Display-Owner'] = input.ownerToken
  return headers
}

export class DisplayApiError extends Error {
  status: number
  code: string
  constructor(status: number, message: string, code = 'error') {
    super(message)
    this.status = status
    this.code = code
  }
}

async function readJson(
  res: Response,
): Promise<Record<string, unknown>> {
  const text = await res.text()
  try {
    return JSON.parse(text) as Record<string, unknown>
  } catch {
    return { message: text }
  }
}

export type DisplayRequestFn = (
  path: string,
  init?: RequestInit,
) => Promise<{ status: number; data: Record<string, unknown> }>

export function createFetchDisplayRequest(apiBase: string): DisplayRequestFn {
  const base = String(apiBase || '').replace(/\/$/, '')
  return async (path, init = {}) => {
    let res: Response
    try {
      res = await fetch(`${base}${path}`, init)
    } catch {
      throw new DisplayApiError(0, '连不上大屏，请再试一次', 'fetch_failed')
    }
    return { status: res.status, data: await readJson(res) }
  }
}

export function createDisplayClient(
  apiBase: string,
  requestFn: DisplayRequestFn = createFetchDisplayRequest(apiBase),
): DisplayClient {
  const base = String(apiBase || '').replace(/\/$/, '')

  async function call(
    path: string,
    init: RequestInit = {},
  ): Promise<Record<string, unknown>> {
    const { status, data } = await requestFn(path, init)
    if (status < 200 || status >= 300) {
      throw new DisplayApiError(
        status,
        String(data.message || data.error || `HTTP ${status}`),
        String(data.error || 'error'),
      )
    }
    return data
  }

  return {
    apiBase: base,
    async request(code) {
      const data = await call(`/v1/display/r/${encodeURIComponent(code)}/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      })
      if (typeof data.requestId !== 'string' || typeof data.matchCode !== 'string') {
        throw new DisplayApiError(500, '申请没有返回号码', 'bad_response')
      }
      if ('claimToken' in data && data.claimToken) {
        throw new DisplayApiError(500, '申请不应带出场凭证', 'leaked_claim')
      }
      return { requestId: data.requestId, matchCode: data.matchCode }
    },
    async getRequest(requestId) {
      const data = await call(`/v1/display/request/${encodeURIComponent(requestId)}`)
      return {
        status: String(data.status || ''),
        matchCode: data.matchCode != null ? String(data.matchCode) : undefined,
        claimToken:
          data.status === 'approved' && typeof data.claimToken === 'string'
            ? data.claimToken
            : undefined,
        message: data.message != null ? String(data.message) : undefined,
      }
    },
    async putPackage(input) {
      const bytes = new TextEncoder().encode(input.packageText).byteLength
      if (bytes > PACKAGE_MAX_BYTES) {
        throw new DisplayApiError(413, '应用包太大，换一个不超过 32MB 的', 'package_too_large')
      }
      const headers = {
        'Content-Type': 'application/json',
        'X-Sepzok-Display-Claim': input.claimToken,
      }
      const begin = await call(
        `/v1/display/r/${encodeURIComponent(input.code)}/package/begin`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ bytes }),
        },
      )
      const uploadId = String(begin.uploadId || '')
      const chunkSize = Math.max(
        1024,
        Math.min(PACKAGE_CHUNK_CHARS, Number(begin.chunkSize) || PACKAGE_CHUNK_CHARS),
      )
      if (!uploadId) {
        throw new DisplayApiError(500, '上传没有开始', 'bad_response')
      }
      const text = input.packageText
      const total = Math.max(1, Math.ceil(text.length / chunkSize))
      input.onProgress?.({ sentChunks: 0, totalChunks: total, ratio: 0 })
      for (let index = 0; index < total; index += 1) {
        await call(`/v1/display/r/${encodeURIComponent(input.code)}/package/chunk`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            uploadId,
            index,
            total,
            data: text.slice(index * chunkSize, (index + 1) * chunkSize),
          }),
        })
        input.onProgress?.({
          sentChunks: index + 1,
          totalChunks: total,
          ratio: (index + 1) / total,
        })
      }
      const data = await call(
        `/v1/display/r/${encodeURIComponent(input.code)}/package/commit`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            uploadId,
            appName: input.appName || '',
          }),
        },
      )
      return { appName: String(data.appName || input.appName || '') }
    },
    async heartbeat(code, claimToken) {
      await call(`/v1/display/r/${encodeURIComponent(code)}/heartbeat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Sepzok-Display-Claim': claimToken,
        },
        body: '{}',
      })
    },
    async release(code, claimToken) {
      const data = await call(`/v1/display/r/${encodeURIComponent(code)}/release`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Sepzok-Display-Claim': claimToken,
        },
        body: '{}',
      })
      return {
        claimNonce: data.claimNonce != null ? String(data.claimNonce) : undefined,
      }
    },
    async getState(code, extra = {}) {
      return call(`/v1/display/r/${encodeURIComponent(code)}/state`, {
        headers: extra,
      })
    },
    async beginXfer(input) {
      const data = await call(`/v1/display/r/${encodeURIComponent(input.code)}/xfer/begin`, {
        method: 'POST',
        headers: xferAuth(input),
        body: JSON.stringify({
          kind: input.kind,
          direction: input.direction,
          name: input.name,
          appId: input.appId || '',
          files: input.files,
        }),
      })
      const uploadId = String(data.uploadId || '')
      if (!uploadId) throw new DisplayApiError(500, '传输没有开始', 'bad_response')
      return { uploadId }
    },
    async putXferText(input) {
      const headers = xferAuth(input)
      const chunks = splitXferChunks(input.text)
      const total = chunks.length
      input.onProgress?.({ sentChunks: 0, totalChunks: total, ratio: 0 })
      for (let index = 0; index < total; index += 1) {
        await call(`/v1/display/r/${encodeURIComponent(input.code)}/xfer/chunk`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            uploadId: input.uploadId,
            path: input.path,
            index,
            total,
            data: chunks[index],
          }),
        })
        input.onProgress?.({
          sentChunks: index + 1,
          totalChunks: total,
          ratio: (index + 1) / total,
        })
      }
    },
    async commitXfer(input) {
      await call(`/v1/display/r/${encodeURIComponent(input.code)}/xfer/commit`, {
        method: 'POST',
        headers: xferAuth(input),
        body: JSON.stringify({ uploadId: input.uploadId }),
      })
    },
    async getXferFile(input) {
      const headers = xferAuth(input)
      const q = new URLSearchParams({
        uploadId: input.uploadId,
        path: input.path,
      })
      if (input.ticket) q.set('ticket', input.ticket)
      const data = await call(
        `/v1/display/r/${encodeURIComponent(input.code)}/xfer/file?${q.toString()}`,
        { headers },
      )
      return String(data.data ?? '')
    },
    async ackXfer(input) {
      await call(`/v1/display/r/${encodeURIComponent(input.code)}/xfer/ack`, {
        method: 'POST',
        headers: xferAuth(input),
        body: JSON.stringify({ uploadId: input.uploadId }),
      })
    },
  }
}
