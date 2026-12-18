import { useEffect, useState, type ReactNode } from 'react'
import { useT } from '../../../lib/i18n/react'
import { PlanWrapField } from './PlanWrapField.tsx'

export function PlanGroupBlock({
  groupId,
  title,
  description,
  selected,
  readOnly = false,
  quoteable = false,
  onSelectGroup,
  onTitle,
  onDescription,
  children,
}: {
  groupId: string
  title: string
  description?: string
  selected: boolean
  readOnly?: boolean
  quoteable?: boolean
  onSelectGroup: () => void
  onTitle?: (title: string) => void
  onDescription?: (value: string) => void
  children: ReactNode
}) {
  const tr = useT()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(title)
  const [descDraft, setDescDraft] = useState(description || '')
  useEffect(() => {
    setDraft(title)
  }, [title])
  useEffect(() => {
    setDescDraft(description || '')
  }, [description])
  return (
    <section
      className={`studio-create-plan-group${selected ? ' is-selected' : ''}`}
      data-group-id={groupId}
    >
      {quoteable ? (
        <button
          type="button"
          className="studio-create-plan-group-title"
          aria-pressed={selected}
          onClick={onSelectGroup}
        >
          {title || tr('studio.createPlan.metaGroup')}
        </button>
      ) : readOnly ? (
        <p className="studio-create-plan-group-title">
          {title || tr('studio.createPlan.metaGroup')}
        </p>
      ) : editing && onTitle ? (
        <PlanWrapField
          className="studio-create-plan-group-title-input"
          value={draft}
          ariaLabel={title}
          onChange={setDraft}
          onCommit={() => {
            onTitle(draft)
            setEditing(false)
          }}
        />
      ) : (
        <button
          type="button"
          className="studio-create-plan-group-title"
          aria-pressed={selected}
          onClick={() => {
            onSelectGroup()
            if (onTitle) setEditing(true)
          }}
        >
          {title || tr('studio.createPlan.metaGroup')}
        </button>
      )}
      {readOnly ? (
        description ? (
          <p className="studio-create-plan-group-desc">{description}</p>
        ) : null
      ) : onDescription ? (
        <PlanWrapField
          className="studio-create-plan-group-desc"
          value={descDraft}
          ariaLabel={tr('studio.createPlan.groupDescriptionPlaceholder')}
          placeholder={tr('studio.createPlan.groupDescriptionPlaceholder')}
          onChange={setDescDraft}
          onCommit={() => onDescription(descDraft)}
        />
      ) : null}
      <ol className="studio-create-plan-list" aria-label={title}>
        {children}
      </ol>
    </section>
  )
}

