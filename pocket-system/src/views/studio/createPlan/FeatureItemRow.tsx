import { useEffect, useState, type CSSProperties } from 'react'
import type { CreatePlanItem } from '../../../lib/studio/createPlan.ts'
import { PlanWrapField } from './PlanWrapField.tsx'
import { StatusMark } from './StatusMark.tsx'

export function FeatureItemRow({
  index,
  groupId,
  item,
  selected,
  selectedNeedId,
  readOnly = false,
  quoteable = false,
  workActive = false,
  pulseIndex = -1,
  onSelect,
  onSelectNeed,
  onLabel,
  onToggleDone,
}: {
  index: number
  groupId: string
  item: CreatePlanItem
  selected: boolean
  selectedNeedId: string | null
  readOnly?: boolean
  quoteable?: boolean
  /** Making animation: doing, or busy first-chapter open rows. */
  workActive?: boolean
  /** Stagger pulse within the active chapter set. */
  pulseIndex?: number
  onSelect: () => void
  onSelectNeed: (needId: string) => void
  onLabel: (label: string) => void
  onToggleDone: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [labelDraft, setLabelDraft] = useState(item.label)
  useEffect(() => {
    setLabelDraft(item.label)
  }, [item.id, item.label])
  const current = item.status === 'doing'
  const pulseStyle: CSSProperties | undefined =
    workActive && pulseIndex >= 0
      ? ({ ['--plan-pulse-i']: pulseIndex } as CSSProperties)
      : undefined
  return (
    <li
      className={`studio-create-plan-item${current ? ' is-current' : ''}${workActive ? ' is-active' : ''}${selected ? ' is-selected' : ''}`}
      data-status={item.status}
      data-group-id={groupId}
      aria-current={workActive ? 'step' : undefined}
      style={pulseStyle}
    >
      <StatusMark
        status={item.status}
        pulse={workActive}
        onToggle={readOnly ? undefined : onToggleDone}
      />
      <span className="studio-create-plan-item-index" aria-hidden>
        {index}
      </span>
      <div className="studio-create-plan-item-main">
        {editing && !readOnly ? (
          <PlanWrapField
            className="studio-create-plan-item-input"
            value={labelDraft}
            ariaLabel={item.label}
            onChange={setLabelDraft}
            onCommit={() => {
              onLabel(labelDraft)
              if (!labelDraft.trim()) setLabelDraft(item.label)
              setEditing(false)
            }}
          />
        ) : quoteable ? (
          <button
            type="button"
            className="studio-create-plan-item-label"
            onClick={onSelect}
          >
            {item.label}
          </button>
        ) : readOnly ? (
          <span className="studio-create-plan-item-label">{item.label}</span>
        ) : (
          <button
            type="button"
            className="studio-create-plan-item-label"
            onClick={() => {
              onSelect()
              setEditing(true)
            }}
          >
            {item.label}
          </button>
        )}
        {item.needs?.length ? (
          <div className="studio-create-plan-needs">
            {item.needs.map((need) =>
              readOnly ? (
                <span key={need.id} className="studio-create-plan-need">
                  {need.label}
                </span>
              ) : (
                <button
                  key={need.id}
                  type="button"
                  className={`studio-create-plan-need${selectedNeedId === need.id ? ' is-selected' : ''}`}
                  onClick={() => onSelectNeed(need.id)}
                >
                  {need.label}
                </button>
              ),
            )}
          </div>
        ) : null}
        {item.status === 'dropped' && item.skipReason ? (
          <p className="studio-create-plan-skip-reason">{item.skipReason}</p>
        ) : null}
      </div>
    </li>
  )
}

