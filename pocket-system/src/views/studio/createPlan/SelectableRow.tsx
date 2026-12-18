import { useEffect, useState } from 'react'
import { PlanWrapField } from './PlanWrapField.tsx'
import { StatusMark } from './StatusMark.tsx'

export function SelectableRow({
  selected,
  status,
  label,
  value,
  skipReason,
  readOnly = false,
  quoteable = false,
  onSelect,
  onCommit,
}: {
  selected: boolean
  status: 'todo' | 'done' | 'dropped'
  label: string
  value: string
  skipReason?: string
  readOnly?: boolean
  quoteable?: boolean
  onSelect: () => void
  onCommit?: (value: string) => void
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value)
  useEffect(() => {
    setDraft(value)
  }, [value])
  return (
    <li
      className={`studio-create-plan-item${selected ? ' is-selected' : ''}`}
      data-status={status}
    >
      <StatusMark status={status} />
      <div className="studio-create-plan-item-main">
        <span className="studio-create-plan-field-label">{label}</span>
        {editing && onCommit && !readOnly ? (
          <PlanWrapField
            className="studio-create-plan-item-input"
            value={draft}
            ariaLabel={label}
            onChange={setDraft}
            onCommit={() => {
              onCommit(draft)
              setEditing(false)
            }}
          />
        ) : quoteable ? (
          <button
            type="button"
            className="studio-create-plan-item-label"
            onClick={onSelect}
          >
            {value || label}
          </button>
        ) : readOnly ? (
          <span className="studio-create-plan-item-label">{value || label}</span>
        ) : (
          <button
            type="button"
            className="studio-create-plan-item-label"
            onClick={() => {
              onSelect()
              if (onCommit) setEditing(true)
            }}
          >
            {value || label}
          </button>
        )}
        {status === 'dropped' && skipReason ? (
          <p className="studio-create-plan-skip-reason">{skipReason}</p>
        ) : null}
      </div>
    </li>
  )
}

