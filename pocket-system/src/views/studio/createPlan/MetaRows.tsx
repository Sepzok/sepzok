import { AppIconBadge } from '../../../components/AppIconBadge'
import type { AppIcon } from '../../../types.ts'
import { APP_ICON_IDS } from '../../../lib/appIcons/catalog.ts'
import { useT } from '../../../lib/i18n/react'
import {
  isCreatePlanIconReady,
  parseCreatePlanIconHex,
  type CreatePlan,
} from '../../../lib/studio/createPlan.ts'
import {
  createPlanQuoteMatches,
  type CreatePlanQuote,
} from '../../../lib/studio/createPlanQuote.ts'
import type { PlanSel } from './planSel.ts'
import { SelectableRow } from './SelectableRow.tsx'
import { StatusMark } from './StatusMark.tsx'

export function MetaRows({
  plan,
  sel,
  readOnly = false,
  quoteable = false,
  quote = null,
  onQuote,
  onSelect,
  onName,
  onDescription,
  onIcon,
}: {
  plan: CreatePlan
  sel: PlanSel | null
  readOnly?: boolean
  quoteable?: boolean
  quote?: CreatePlanQuote | null
  onQuote?: (next: CreatePlanQuote) => void
  onSelect: (sel: PlanSel) => void
  onName: (name: string) => void
  onDescription: (value: string) => void
  onIcon: (icon: AppIcon) => void
}) {
  const tr = useT()
  const nameValue = plan.name || ''
  const iconReady = isCreatePlanIconReady(plan.icon)
  const iconQuote = plan.icon?.id || tr('studio.createPlan.iconLabel')
  const iconSelected =
    (quoteable &&
      createPlanQuoteMatches(quote, 'plan', { kind: 'meta', field: 'icon' })) ||
    (!readOnly && sel?.kind === 'meta' && sel.field === 'icon')
  const paintIcon = (patch: {
    id?: string
    color?: string
    background?: string
  }) => {
    const id = patch.id || plan.icon?.id
    if (!id) return
    const sameId = id === plan.icon?.id
    const color =
      parseCreatePlanIconHex(patch.color) ??
      (sameId ? parseCreatePlanIconHex(plan.icon?.color) : undefined)
    const background =
      parseCreatePlanIconHex(patch.background) ??
      (sameId ? parseCreatePlanIconHex(plan.icon?.background) : undefined)
    onIcon({
      kind: 'catalog',
      id,
      ...(color ? { color } : {}),
      ...(background ? { background } : {}),
    })
  }
  return (
    <>
      <SelectableRow
        selected={
          quoteable
            ? createPlanQuoteMatches(quote, 'plan', { kind: 'meta', field: 'name' })
            : !readOnly && sel?.kind === 'meta' && sel.field === 'name'
        }
        status={plan.name?.trim() ? 'done' : 'todo'}
        label={tr('studio.createPlan.nameLabel')}
        value={nameValue}
        readOnly={readOnly}
        quoteable={quoteable}
        onSelect={() => {
          if (quoteable) {
            onQuote?.({
              source: 'plan',
              label: nameValue || tr('studio.createPlan.nameLabel'),
              target: { kind: 'meta', field: 'name' },
            })
            return
          }
          onSelect({ kind: 'meta', field: 'name' })
        }}
        onCommit={onName}
      />
      <li
        className={`studio-create-plan-item${iconSelected ? ' is-selected' : ''}`}
        data-status={iconReady ? 'done' : 'todo'}
      >
        <StatusMark status={iconReady ? 'done' : 'todo'} />
        <div className="studio-create-plan-item-main">
          <span className="studio-create-plan-field-label">
            {tr('studio.createPlan.iconLabel')}
          </span>
          {quoteable ? (
            <button
              type="button"
              className="studio-create-plan-item-label studio-create-plan-icon-value"
              onClick={() =>
                onQuote?.({
                  source: 'plan',
                  label: iconQuote,
                  target: { kind: 'meta', field: 'icon' },
                })
              }
            >
              {plan.icon?.id ? (
                <AppIconBadge icon={plan.icon} size={28} name={plan.icon.id} />
              ) : null}
              <span>{iconQuote}</span>
            </button>
          ) : readOnly ? (
            <span className="studio-create-plan-item-label studio-create-plan-icon-value">
              {plan.icon?.id ? (
                <AppIconBadge icon={plan.icon} size={28} name={plan.icon.id} />
              ) : null}
              <span>{iconQuote}</span>
            </span>
          ) : (
            <button
              type="button"
              className="studio-create-plan-item-label studio-create-plan-icon-value"
              onClick={() => onSelect({ kind: 'meta', field: 'icon' })}
            >
              {plan.icon?.id ? (
                <AppIconBadge icon={plan.icon} size={28} name={plan.icon.id} />
              ) : null}
              <span>{iconQuote}</span>
            </button>
          )}
          {iconSelected && !quoteable ? (
            <div className="studio-create-plan-icon-pop">
              <div
                className="studio-create-plan-icon-picker"
                role="listbox"
                aria-label={tr('studio.createPlan.iconLabel')}
              >
                {APP_ICON_IDS.map((id) => {
                  const selected = plan.icon?.id === id
                  return (
                    <button
                      key={id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={`studio-create-plan-icon-btn${selected ? ' is-selected' : ''}`}
                      onClick={() => paintIcon({ id })}
                    >
                      <AppIconBadge
                        icon={{
                          kind: 'catalog',
                          id,
                          ...(id === plan.icon?.id
                            ? {
                                color: plan.icon?.color,
                                background: plan.icon?.background,
                              }
                            : {}),
                        }}
                        size={28}
                        name={id}
                      />
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}
        </div>
      </li>
      <SelectableRow
        selected={
          quoteable
            ? createPlanQuoteMatches(quote, 'plan', {
                kind: 'meta',
                field: 'description',
              })
            : !readOnly && sel?.kind === 'meta' && sel.field === 'description'
        }
        status={plan.description?.trim() ? 'done' : 'todo'}
        label={tr('studio.createPlan.descriptionLabel')}
        value={plan.description || ''}
        readOnly={readOnly}
        quoteable={quoteable}
        onSelect={() => {
          if (quoteable) {
            onQuote?.({
              source: 'plan',
              label: plan.description || tr('studio.createPlan.descriptionLabel'),
              target: { kind: 'meta', field: 'description' },
            })
            return
          }
          onSelect({ kind: 'meta', field: 'description' })
        }}
        onCommit={onDescription}
      />
    </>
  )
}

