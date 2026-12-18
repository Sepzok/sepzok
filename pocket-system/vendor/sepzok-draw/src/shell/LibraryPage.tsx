import { useMemo, useState } from 'react'
import type { DrawDoc } from '../doc/types.ts'
import {
  createWork,
  deleteWork,
  duplicateWork,
  kindLabel,
  loadWorksIndex,
  readWorkDoc,
  saveWorksIndex,
  type DrawWorkMeta,
} from '../store/works.ts'
import type { DrawHost } from './host.ts'
import { Ico, ic } from './icons.tsx'

function formatWhen(ts: number): string {
  return new Date(ts).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export function LibraryPage({
  host,
  onOpen,
}: {
  host: DrawHost
  onOpen: (doc: DrawDoc, id: string) => void
}) {
  const [index, setIndex] = useState(() => loadWorksIndex())
  const [menuId, setMenuId] = useState<string | null>(null)
  const items = useMemo(() => index.items, [index])

  function open(id: string) {
    const doc = readWorkDoc(id)
    if (!doc) return
    const cur = loadWorksIndex()
    saveWorksIndex({ ...cur, activeId: id })
    onOpen(doc, id)
  }

  function makeNew() {
    const { id, doc } = createWork('sprite')
    setIndex(loadWorksIndex())
    onOpen(doc, id)
  }

  function onDuplicate(id: string) {
    const copy = duplicateWork(id)
    setMenuId(null)
    if (!copy) return
    setIndex(loadWorksIndex())
    onOpen(copy.doc, copy.id)
  }

  function onDelete(id: string) {
    setIndex(deleteWork(id))
    setMenuId(null)
  }

  return (
    <div className="draw-shell works" data-surface="library">
      <header className="draw-top">
        {host.onBack ? (
          <button type="button" className="icon-btn" aria-label="关闭" onClick={host.onBack}>
            <Ico d={ic.close} />
          </button>
        ) : (
          <span />
        )}
        <h1>画稿</h1>
        <div className="draw-top-end">
          <button type="button" className="export-btn" onClick={makeNew}>
            新建
          </button>
        </div>
      </header>
      <div className="works-body">
        <button type="button" className="work-new" onClick={makeNew}>
          <span className="work-new-mark">+</span>
          <span>新建画稿</span>
        </button>
        {items.map((item) => (
          <WorkCard
            key={item.id}
            item={item}
            menuOpen={menuId === item.id}
            onOpen={() => open(item.id)}
            onMenu={() => setMenuId(menuId === item.id ? null : item.id)}
            onDuplicate={() => onDuplicate(item.id)}
            onDelete={() => onDelete(item.id)}
          />
        ))}
      </div>
    </div>
  )
}

function WorkCard({
  item,
  menuOpen,
  onOpen,
  onMenu,
  onDuplicate,
  onDelete,
}: {
  item: DrawWorkMeta
  menuOpen: boolean
  onOpen: () => void
  onMenu: () => void
  onDuplicate: () => void
  onDelete: () => void
}) {
  return (
    <article className="work-card">
      <button type="button" className="work-thumb" onClick={onOpen} aria-label={`打开 ${item.name}`}>
        {item.thumb ? <img src={item.thumb} alt="" /> : <span className="work-thumb-empty" />}
      </button>
      <div className="work-meta">
        <button type="button" className="work-name" onClick={onOpen}>
          {item.name}
        </button>
        <p>
          <span>
            {kindLabel(item.kind)} · {item.width}×{item.height}
          </span>
          <span>{formatWhen(item.updatedAt)}</span>
        </p>
        <button type="button" className="icon-btn work-more" aria-label="更多" aria-expanded={menuOpen} onClick={onMenu}>
          <Ico d={ic.more} />
        </button>
        {menuOpen ? (
          <div className="work-pop" role="menu">
            <button type="button" role="menuitem" onClick={onDuplicate}>
              复制
            </button>
            <button type="button" role="menuitem" onClick={onDelete}>
              删除
            </button>
          </div>
        ) : null}
      </div>
    </article>
  )
}
