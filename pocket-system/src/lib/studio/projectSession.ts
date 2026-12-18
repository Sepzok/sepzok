/**
 * Project coding session: pick a folder root, attach official.coding.
 * Android uses SAF document tree; browser uses File System Access API.
 * Missing bridge → fail visible (do not fall back to light-app files).
 */
import {
  createMemoryProjectBackend,
  setProjectFsBackend,
  type ProjectFsBackend,
} from '../agent/projectFs.ts'
import { OFFICIAL_HARNESS_IDS } from '../agent/harnessPacks/types.ts'
import { getOfficialHarnessPack } from '../agent/harnessPacks/official.ts'
import {
  androidClearProjectDirectory,
  androidPickProjectDirectory,
  androidProjectFsStatus,
  createAndroidProjectBackend,
  hasAndroidProjectFs,
} from './androidProjectFs.ts'

export type ProjectSessionState = {
  rootLabel: string
  harnessId: typeof OFFICIAL_HARNESS_IDS.coding
  recent: string[]
}

const RECENT_KEY = 'sepzok.project.recentRoots'
const MAX_RECENT = 8

type DirHandle = FileSystemDirectoryHandle

let currentLabel = ''
const sessionListeners = new Set<() => void>()

export function subscribeProjectSession(listener: () => void): () => void {
  sessionListeners.add(listener)
  return () => {
    sessionListeners.delete(listener)
  }
}

function notifyProjectSession(): void {
  for (const fn of sessionListeners) fn()
}

function loadRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((x): x is string => typeof x === 'string').slice(0, MAX_RECENT)
  } catch {
    return []
  }
}

function saveRecent(label: string): void {
  const next = [label, ...loadRecent().filter((x) => x !== label)].slice(0, MAX_RECENT)
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next))
  } catch {
    /* ignore quota */
  }
}

function backendFromDirectoryHandle(root: DirHandle): ProjectFsBackend {
  async function getFileHandle(rel: string, create = false): Promise<FileSystemFileHandle> {
    const parts = rel.split('/').filter(Boolean)
    if (!parts.length) throw new Error('路径不能为空')
    let dir: FileSystemDirectoryHandle = root
    for (let i = 0; i < parts.length - 1; i++) {
      dir = await dir.getDirectoryHandle(parts[i]!, { create })
    }
    return dir.getFileHandle(parts[parts.length - 1]!, { create })
  }

  return {
    async list(relDir) {
      let dir: FileSystemDirectoryHandle = root
      if (relDir !== '.') {
        for (const part of relDir.split('/').filter(Boolean)) {
          dir = await dir.getDirectoryHandle(part)
        }
      }
      const names: string[] = []
      // FileSystemDirectoryHandle is async-iterable in supporting browsers.
      for await (const [name, handle] of dir as unknown as AsyncIterable<
        [string, FileSystemHandle]
      >) {
        if (name === '.git' || name === 'node_modules') continue
        names.push(handle.kind === 'directory' ? `${name}/` : name)
      }
      return names.sort()
    },
    async read(rel, offset, limit) {
      const fh = await getFileHandle(rel)
      const file = await fh.getFile()
      const text = await file.text()
      if (offset == null && limit == null) return text
      const lines = text.split('\n')
      const start = Math.max(0, offset ?? 0)
      const end = limit == null ? lines.length : start + Math.max(0, limit)
      return lines.slice(start, end).join('\n')
    },
    async write(rel, contents) {
      const fh = await getFileHandle(rel, true)
      const w = await fh.createWritable()
      await w.write(contents)
      await w.close()
    },
    async edit(rel, oldString, newString) {
      const text = await this.read(rel)
      const idx = text.indexOf(oldString)
      if (idx < 0) throw new Error('找不到要替换的原文')
      if (text.indexOf(oldString, idx + 1) >= 0) {
        throw new Error('原文在文件中出现多次，请写更长的唯一片段')
      }
      await this.write(
        rel,
        text.slice(0, idx) + newString + text.slice(idx + oldString.length),
      )
    },
    async delete(rel) {
      const parts = rel.split('/').filter(Boolean)
      const name = parts.pop()
      if (!name) throw new Error('路径不能为空')
      let dir: FileSystemDirectoryHandle = root
      for (const part of parts) {
        dir = await dir.getDirectoryHandle(part)
      }
      await dir.removeEntry(name, { recursive: true })
    },
    async rename(fromRel, toRel) {
      const text = await this.read(fromRel)
      await this.write(toRel, text)
      await this.delete(fromRel)
    },
    async runCommand() {
      throw new Error('浏览器里不能在项目根执行命令；请用安装版或本机桌面')
    },
  }
}

export function getProjectSessionState(): ProjectSessionState {
  return {
    rootLabel: currentLabel,
    harnessId: OFFICIAL_HARNESS_IDS.coding,
    recent: loadRecent(),
  }
}

export function clearProjectSession(): void {
  currentLabel = ''
  setProjectFsBackend(null)
  if (hasAndroidProjectFs()) {
    try {
      androidClearProjectDirectory()
    } catch {
      /* clear still drops JS backend */
    }
  }
  notifyProjectSession()
}

/** Re-bind Android SAF tree after reload when native prefs still hold a root. */
export function restoreAndroidProjectSessionIfNeeded(): ProjectSessionState | null {
  if (!hasAndroidProjectFs()) return null
  if (currentLabel) return getProjectSessionState()
  try {
    const st = androidProjectFsStatus()
    if (!st.hasRoot || !st.label) return null
    currentLabel = st.label
    setProjectFsBackend(createAndroidProjectBackend(), currentLabel)
    notifyProjectSession()
    return getProjectSessionState()
  } catch {
    return null
  }
}

/** True when this host can complete「选项目文件夹」主路径. */
export function canUseProjectSurface(): boolean {
  if (hasAndroidProjectFs()) return true
  const w = window as Window & {
    showDirectoryPicker?: unknown
  }
  return typeof w.showDirectoryPicker === 'function'
}

export async function pickProjectDirectory(): Promise<ProjectSessionState> {
  if (hasAndroidProjectFs()) {
    const label = await androidPickProjectDirectory()
    currentLabel = label
    setProjectFsBackend(createAndroidProjectBackend(), currentLabel)
    saveRecent(currentLabel)
    notifyProjectSession()
    return getProjectSessionState()
  }
  const w = window as Window & {
    showDirectoryPicker?: (opts?: {
      mode?: 'read' | 'readwrite'
    }) => Promise<DirHandle>
  }
  if (typeof w.showDirectoryPicker !== 'function') {
    throw new Error('当前环境不能选择文件夹；请用支持目录选择的浏览器或安装版')
  }
  const handle = await w.showDirectoryPicker({ mode: 'readwrite' })
  currentLabel = handle.name || '项目'
  setProjectFsBackend(backendFromDirectoryHandle(handle), currentLabel)
  saveRecent(currentLabel)
  notifyProjectSession()
  return getProjectSessionState()
}

/** Tests / DEV: bind an in-memory project without a picker. */
export function bindMemoryProjectForTests(
  label: string,
  files: Record<string, string> = {},
): ProjectSessionState {
  currentLabel = label
  setProjectFsBackend(createMemoryProjectBackend(files), label)
  saveRecent(label)
  notifyProjectSession()
  return getProjectSessionState()
}

export function codingPackOrThrow() {
  const pack = getOfficialHarnessPack(OFFICIAL_HARNESS_IDS.coding)
  if (!pack) throw new Error('缺少 official.coding')
  return pack
}
