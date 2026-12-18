import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Button } from '../../components/Button'
import { newId } from '../../lib/id.ts'
import { displayPlanGroup } from '../../lib/studio/createPlanTypes.ts'
import { useT } from '../../lib/i18n/react'
import type {
  CreatePlan,
  CreatePlanNeed,
  CreatePlanOpinion,
} from '../../lib/studio/createPlan.ts'
import {
  CREATE_PLAN_MAX_GROUPS,
  CREATE_PLAN_MAX_ITEMS_PER_GROUP,
  CREATE_PLAN_META_GROUP_ID,
  addCreatePlanGroup,
  addCreatePlanItem,
  cloneCreatePlan,
  createPlanRegionGroups,
  planContentEqual,
  removeCreatePlanGroup,
  removeCreatePlanItem,
  setCreatePlanDescription,
  setCreatePlanGroupDescription,
  setCreatePlanGroupOpinions,
  setCreatePlanGroupTitle,
  setCreatePlanIcon,
  setCreatePlanItemLabel,
  setCreatePlanItemNeeds,
  setCreatePlanItemOpinions,
  setCreatePlanItemStatus,
  setCreatePlanMetaOpinions,
  setCreatePlanName,
  setCreatePlanNeedOpinions,
  shouldFlushCreatePlanDraft,
  shouldShowCreatePlanGoal,
  shouldShowCreatePlanMeta,
} from '../../lib/studio/createPlan.ts'
import {
  createPlanQuoteMatches,
  type CreatePlanQuote,
} from '../../lib/studio/createPlanQuote.ts'
import {
  planItemPulseIndex,
  planItemShowsDoingPulse,
  planItemWorkFocus,
} from '../../lib/studio/planItemLive.ts'
import type { VisiblePlanActionScope } from '../../lib/createGuide/ideaAppActions.ts'
import { CreatePlanRunBar } from './createPlanFootSlot.tsx'
import { FeatureItemRow } from './createPlan/FeatureItemRow.tsx'
import { MetaRows } from './createPlan/MetaRows.tsx'
import { PlanGroupBlock } from './createPlan/PlanGroupBlock.tsx'
import { PlanWrapField } from './createPlan/PlanWrapField.tsx'
import type { PlanSel } from './createPlan/planSel.ts'

export { PlanWrapField } from './createPlan/PlanWrapField.tsx'


export function CreatePlanPanel({
  plan,
  appName = '',
  onChange,
  onDraftChange,
  onConfirm,
  busy,
  readOnly = false,
  showRunBar,
  onQuote,
  quote,
  scopeActions,
}: {
  plan: CreatePlan | null | undefined
  appName?: string
  onChange: (update: (current: CreatePlan) => CreatePlan) => void
  onDraftChange?: (draft: CreatePlan | null) => void
  onConfirm: () => void
  busy?: boolean
  readOnly?: boolean
  showRunBar?: boolean
  onQuote?: (next: CreatePlanQuote) => void
  quote?: CreatePlanQuote | null
  scopeActions?: VisiblePlanActionScope | null
}) {
  const tr = useT()
  const [draft, setDraft] = useState<CreatePlan | null>(
    plan ? cloneCreatePlan(plan) : null,
  )
  const [sel, setSel] = useState<PlanSel | null>(null)
  const [opinionDraft, setOpinionDraft] = useState('')
  const [editingOpinionId, setEditingOpinionId] = useState<string | null>(null)
  const [groupAdd, setGroupAdd] = useState<Record<string, string>>({})
  const [needDraft, setNeedDraft] = useState('')
  const [skipDraft, setSkipDraft] = useState('')
  const showGoal = shouldShowCreatePlanGoal(plan, appName)
  const showMeta = shouldShowCreatePlanMeta(plan)
  const draftRef = useRef(draft)
  draftRef.current = draft
  const quoteable = Boolean(readOnly && onQuote)
  const runBarVisible = showRunBar ?? !readOnly
  const workFocus = planItemWorkFocus(draft ?? plan, Boolean(busy))
  const quotePlan = (next: CreatePlanQuote) => {
    onQuote?.(next)
  }

  useEffect(() => {
    if (readOnly) return
    onDraftChange?.(draft)
  }, [draft, onDraftChange, readOnly])

  useLayoutEffect(() => {
    if (!plan) {
      if (draftRef.current) {
        setDraft(null)
        if (!readOnly) onDraftChange?.(null)
      }
      return
    }
    const current = draftRef.current
    if (current && planContentEqual(current, plan)) return
    if (current && shouldFlushCreatePlanDraft(current, plan)) return
    const next = cloneCreatePlan(plan)
    setDraft(next)
    if (!readOnly) onDraftChange?.(next)
    setSel(null)
    setOpinionDraft('')
    setEditingOpinionId(null)
    setSkipDraft('')
  }, [plan, onDraftChange, readOnly])

  const groups = createPlanRegionGroups(draft).map(group =>
    displayPlanGroup(group, tr('studio.createPlan.featuresGroup')),
  )
  const dirty = Boolean(draft && plan && !planContentEqual(draft, plan))

  const selectedOpinions = useMemo((): CreatePlanOpinion[] => {
    if (!draft || !sel) return []
    if (sel.kind === 'meta') return draft.opinions ?? []
    if (sel.kind === 'group') {
      return groups.find((group) => group.id === sel.groupId)?.opinions ?? []
    }
    if (sel.kind === 'item') {
      return (
        groups
          .find((group) => group.id === sel.groupId)
          ?.items.find((item) => item.id === sel.itemId)?.opinions ?? []
      )
    }
    if (sel.kind === 'need') {
      return (
        groups
          .find((group) => group.id === sel.groupId)
          ?.items.find((item) => item.id === sel.itemId)
          ?.needs?.find((need) => need.id === sel.needId)?.opinions ?? []
      )
    }
    return []
  }, [draft, groups, sel])

  const writeOpinions = (opinions: CreatePlanOpinion[]) => {
    if (!draft || !sel) return
    if (sel.kind === 'meta') {
      setDraft(setCreatePlanMetaOpinions(draft, opinions))
      return
    }
    if (sel.kind === 'group') {
      setDraft(setCreatePlanGroupOpinions(draft, sel.groupId, opinions))
      return
    }
    if (sel.kind === 'item') {
      setDraft(setCreatePlanItemOpinions(draft, sel.itemId, opinions))
      return
    }
    if (sel.kind === 'need') {
      setDraft(
        setCreatePlanNeedOpinions(draft, sel.itemId, sel.needId, opinions),
      )
    }
  }

  const addOpinion = (label: string) => {
    const text = label.trim()
    if (!text || !sel) return
    if (editingOpinionId) {
      writeOpinions(
        selectedOpinions.map((row) =>
          row.id === editingOpinionId ? { ...row, label: text } : row,
        ),
      )
      setEditingOpinionId(null)
    } else {
      writeOpinions([...selectedOpinions, { id: newId('op'), label: text }])
    }
    setOpinionDraft('')
  }

  const handleConfirm = () => {
    if (!readOnly && draft && dirty) onChange(() => draft)
    onConfirm()
    setSel(null)
  }

  const addToGroup = (groupId: string) => {
    if (!draft) return
    const label = (groupAdd[groupId] || '').trim()
    if (!label) return
    setDraft(addCreatePlanItem(draft, label, groupId))
    setGroupAdd((current) => ({ ...current, [groupId]: '' }))
  }

  const selectedNeed =
    sel?.kind === 'need'
      ? groups
          .find((group) => group.id === sel.groupId)
          ?.items.find((item) => item.id === sel.itemId)
          ?.needs?.find((need) => need.id === sel.needId)
      : undefined

  return (
    <section
      className={`studio-create-plan${readOnly ? ' is-readonly' : ''}`}
      aria-label={tr('studio.createPlan.taskPlan')}
      data-testid="create-plan-panel"
    >
      {plan && showGoal && draft?.goal.trim() ? (
        <p className="studio-create-plan-goal-title">{draft.goal}</p>
      ) : null}

      {draft ? (
        <div className="studio-create-plan-groups">
          {showMeta ? (
            <PlanGroupBlock
              groupId={CREATE_PLAN_META_GROUP_ID}
              title={tr('studio.createPlan.metaGroup')}
              selected={
                quoteable
                  ? createPlanQuoteMatches(quote, 'plan', {
                      kind: 'meta',
                      field: 'group',
                    })
                  : !readOnly && sel?.kind === 'meta'
              }
              onSelectGroup={() => {
                if (quoteable) {
                  quotePlan({
                    source: 'plan',
                    label:
                      draft?.name?.trim() || tr('studio.createPlan.metaGroup'),
                    target: { kind: 'meta', field: 'group' },
                  })
                  return
                }
                if (readOnly) return
                setSel({ kind: 'meta', field: 'name' })
              }}
              readOnly={readOnly}
              quoteable={quoteable}
            >
              <MetaRows
                plan={draft}
                sel={readOnly ? null : sel}
                readOnly={readOnly}
                quoteable={quoteable}
                quote={quote?.source === 'plan' ? quote : null}
                onQuote={quotePlan}
                onSelect={setSel}
                onName={(name) => setDraft(setCreatePlanName(draft, name))}
                onDescription={(value) =>
                  setDraft(setCreatePlanDescription(draft, value))
                }
                onIcon={(icon) => setDraft(setCreatePlanIcon(draft, icon))}
              />
            </PlanGroupBlock>
          ) : null}

          {scopeActions && (scopeActions.provide || scopeActions.invoke.length) ? (
            <PlanGroupBlock
              groupId="create-plan-actions"
              title={tr('studio.createPlan.actionGroup')}
              selected={
                quoteable
                  ? createPlanQuoteMatches(quote, 'plan', {
                      kind: 'group',
                      groupId: 'create-plan-actions',
                    })
                  : false
              }
              onSelectGroup={() => {
                if (!quoteable) return
                quotePlan({
                  source: 'plan',
                  label: tr('studio.createPlan.actionGroup'),
                  target: { kind: 'group', groupId: 'create-plan-actions' },
                })
              }}
              readOnly
              quoteable={quoteable}
            >
              <ol
                className="studio-create-plan-list"
                data-testid="create-plan-action-scope"
                aria-label={tr('studio.createPlan.actionGroup')}
              >
                {scopeActions.provide ? (
                  <li className="studio-create-plan-item" data-status="done">
                    <span className="studio-create-plan-check is-done" aria-hidden />
                    <div className="studio-create-plan-item-main">
                      <span className="studio-create-plan-item-label">
                        {tr('studio.createIm.capability.provide_actions')}
                      </span>
                    </div>
                  </li>
                ) : null}
                {scopeActions.invoke.map((row) => (
                  <li key={row.key} className="studio-create-plan-item" data-status="done">
                    <span className="studio-create-plan-check is-done" aria-hidden />
                    <div className="studio-create-plan-item-main">
                      {quoteable ? (
                        <button
                          type="button"
                          className="studio-create-plan-item-label"
                          onClick={() =>
                            quotePlan({
                              source: 'plan',
                              label: row.label,
                              target: {
                                kind: 'group',
                                groupId: 'create-plan-actions',
                              },
                            })
                          }
                        >
                          {row.label}
                        </button>
                      ) : (
                        <span className="studio-create-plan-item-label">
                          {row.label}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </PlanGroupBlock>
          ) : null}

          {groups.map((group) => (
            <PlanGroupBlock
              key={group.id}
              groupId={group.id}
              title={group.title}
              description={group.description}
              selected={
                quoteable
                  ? createPlanQuoteMatches(quote, 'plan', {
                      kind: 'group',
                      groupId: group.id,
                    })
                  : !readOnly && sel?.kind === 'group' && sel.groupId === group.id
              }
              onSelectGroup={() => {
                if (quoteable) {
                  quotePlan({
                    source: 'plan',
                    label: group.title,
                    target: { kind: 'group', groupId: group.id },
                  })
                  return
                }
                if (readOnly) return
                setSel({ kind: 'group', groupId: group.id })
              }}
              readOnly={readOnly}
              quoteable={quoteable}
              onTitle={(title) =>
                setDraft(setCreatePlanGroupTitle(draft, group.id, title))
              }
              onDescription={(value) =>
                setDraft(setCreatePlanGroupDescription(draft, group.id, value))
              }
            >
              {group.items.map((item, index) => (
                <FeatureItemRow
                  key={item.id}
                  index={index + 1}
                  groupId={group.id}
                  item={item}
                  selected={
                    quoteable
                      ? createPlanQuoteMatches(quote, 'plan', {
                          kind: 'item',
                          groupId: group.id,
                          itemId: item.id,
                          index: index + 1,
                          groupTitle: group.title,
                        })
                      : !readOnly &&
                        ((sel?.kind === 'item' && sel.itemId === item.id) ||
                          (sel?.kind === 'need' && sel.itemId === item.id))
                  }
                  selectedNeedId={
                    !readOnly && sel?.kind === 'need' && sel.itemId === item.id
                      ? sel.needId
                      : null
                  }
                  readOnly={readOnly}
                  quoteable={quoteable}
                  workActive={planItemShowsDoingPulse(item, workFocus.activeIds)}
                  pulseIndex={planItemPulseIndex(item.id, workFocus.activeIds)}
                  onSelect={() => {
                    if (quoteable) {
                      quotePlan({
                        source: 'plan',
                        label: item.label,
                        target: {
                          kind: 'item',
                          groupId: group.id,
                          itemId: item.id,
                          index: index + 1,
                          groupTitle: group.title,
                        },
                      })
                      return
                    }
                    setSel({
                      kind: 'item',
                      groupId: group.id,
                      itemId: item.id,
                    })
                  }}
                  onSelectNeed={(needId) =>
                    setSel({
                      kind: 'need',
                      groupId: group.id,
                      itemId: item.id,
                      needId,
                    })
                  }
                  onLabel={(label) =>
                    setDraft(setCreatePlanItemLabel(draft, item.id, label))
                  }
                  onToggleDone={() =>
                    setDraft(
                      setCreatePlanItemStatus(
                        draft,
                        item.id,
                        item.status === 'done' ? 'todo' : 'done',
                      ),
                    )
                  }
                />
              ))}
              {!readOnly ? (
              <li className="studio-create-plan-item studio-create-plan-add-row">
                <span className="studio-create-plan-check is-add" aria-hidden />
                <PlanWrapField
                  className="studio-create-plan-add-input"
                  value={groupAdd[group.id] || ''}
                  disabled={group.items.length >= CREATE_PLAN_MAX_ITEMS_PER_GROUP}
                  ariaLabel={tr('studio.createPlan.addItemPlaceholder')}
                  placeholder={tr('studio.createPlan.addItemPlaceholder')}
                  onChange={(value) =>
                    setGroupAdd((current) => ({ ...current, [group.id]: value }))
                  }
                  commitOnBlur={false}
                  onCommit={() => addToGroup(group.id)}
                />
              </li>
              ) : null}
            </PlanGroupBlock>
          ))}

          {!readOnly && groups.length < CREATE_PLAN_MAX_GROUPS ? (
            <div className="studio-create-plan-add-group">
              <PlanWrapField
                className="studio-create-plan-add-input"
                value={groupAdd.__new || ''}
                ariaLabel={tr('studio.createPlan.addGroupPlaceholder')}
                placeholder={tr('studio.createPlan.addGroupPlaceholder')}
                onChange={(value) =>
                  setGroupAdd((current) => ({ ...current, __new: value }))
                }
                commitOnBlur={false}
                onCommit={() => {
                  const title = (groupAdd.__new || '').trim()
                  if (!title) return
                  setDraft(addCreatePlanGroup(draft, title))
                  setGroupAdd((current) => ({ ...current, __new: '' }))
                }}
              />
            </div>
          ) : null}

          {!showMeta &&
          groups.length === 0 &&
          !(scopeActions?.provide || scopeActions?.invoke.length) ? (
            <p className="studio-create-plan-empty">
              {tr('studio.createPlan.empty')}
            </p>
          ) : null}
        </div>
      ) : (
        <p className="studio-create-plan-empty">{tr('studio.createPlan.empty')}</p>
      )}

      {draft?.outOfScope?.length ? (
        quoteable ? (
          <ol
            className="studio-create-plan-list"
            aria-label={tr('studio.createPlan.outOfScope')}
          >
            {draft.outOfScope.map((row, index) => (
              <li
                key={`${index}:${row}`}
                className={`studio-create-plan-item${
                  createPlanQuoteMatches(quote, 'plan', {
                    kind: 'outOfScope',
                    index: index + 1,
                  })
                    ? ' is-selected'
                    : ''
                }`}
                data-status="dropped"
              >
                <span className="studio-create-plan-check is-skipped" aria-hidden />
                <button
                  type="button"
                  className="studio-create-plan-item-label"
                  onClick={() =>
                    quotePlan({
                      source: 'plan',
                      label: row,
                      target: { kind: 'outOfScope', index: index + 1 },
                    })
                  }
                >
                  {row}
                </button>
              </li>
            ))}
          </ol>
        ) : (
          <p className="studio-create-plan-scope">
            {tr('studio.createPlan.outOfScope')}
            {draft.outOfScope.join(tr('studio.createPlan.outOfScopeSep'))}
          </p>
        )
      ) : null}

      {!readOnly && sel ? (
        <div className="studio-create-plan-dock" data-testid="create-plan-dock">
          <div className="studio-create-plan-opinions" role="toolbar">
            {sel.kind === 'item' || sel.kind === 'group' ? (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    if (!draft) return
                    if (sel.kind === 'item') {
                      setDraft(removeCreatePlanItem(draft, sel.itemId))
                    } else {
                      setDraft(removeCreatePlanGroup(draft, sel.groupId))
                    }
                    setSel(null)
                  }}
                >
                  {tr('studio.createPlan.remove')}
                </Button>
                {sel.kind === 'item' ? (
                  <>
                    <Button
                      size="sm"
                      variant="ghost"
                      data-testid="create-plan-mark-done"
                      onClick={() => {
                        if (!draft) return
                        setDraft(setCreatePlanItemStatus(draft, sel.itemId, 'done'))
                      }}
                    >
                      {tr('studio.createPlan.markDone')}
                    </Button>
                    <PlanWrapField
                      className="studio-create-plan-add-input"
                      value={skipDraft}
                      ariaLabel={tr('studio.createPlan.skipReasonPlaceholder')}
                      placeholder={tr('studio.createPlan.skipReasonPlaceholder')}
                      onChange={setSkipDraft}
                      commitOnBlur={false}
                      onCommit={() => {
                        if (!draft || sel.kind !== 'item') return
                        const reason = skipDraft.trim()
                        if (!reason) return
                        setDraft(
                          setCreatePlanItemStatus(
                            draft,
                            sel.itemId,
                            'dropped',
                            reason,
                          ),
                        )
                        setSkipDraft('')
                      }}
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      data-testid="create-plan-mark-skip"
                      onClick={() => {
                        if (!draft || sel.kind !== 'item') return
                        const reason = skipDraft.trim()
                        if (!reason) return
                        setDraft(
                          setCreatePlanItemStatus(
                            draft,
                            sel.itemId,
                            'dropped',
                            reason,
                          ),
                        )
                        setSkipDraft('')
                      }}
                    >
                      {tr('studio.createPlan.markSkip')}
                    </Button>
                    <PlanWrapField
                      className="studio-create-plan-add-input"
                      value={needDraft}
                      ariaLabel={tr('studio.createPlan.addNeed')}
                      placeholder={tr('studio.createPlan.addNeed')}
                      onChange={setNeedDraft}
                      commitOnBlur={false}
                      onCommit={() => {
                        if (!draft || sel.kind !== 'item') return
                        const label = needDraft.trim()
                        if (!label) return
                        const group = groups.find((row) => row.id === sel.groupId)
                        const item = group?.items.find((row) => row.id === sel.itemId)
                        const needs: CreatePlanNeed[] = [
                          ...(item?.needs ?? []),
                          {
                            id: newId('need'),
                            label,
                            kind: 'capability',
                          },
                        ]
                        setDraft(setCreatePlanItemNeeds(draft, sel.itemId, needs))
                        setNeedDraft('')
                      }}
                    />
                  </>
                ) : null}
              </>
            ) : null}
            {sel.kind === 'need' && selectedNeed && draft ? (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    const group = groups.find((row) => row.id === sel.groupId)
                    const item = group?.items.find((row) => row.id === sel.itemId)
                    const needs = (item?.needs ?? []).filter(
                      (need) => need.id !== sel.needId,
                    )
                    setDraft(setCreatePlanItemNeeds(draft, sel.itemId, needs))
                    setSel({
                      kind: 'item',
                      groupId: sel.groupId,
                      itemId: sel.itemId,
                    })
                  }}
                >
                  {tr('studio.createPlan.remove')}
                </Button>
                <PlanWrapField
                  className="studio-create-plan-add-input"
                  value={needDraft || selectedNeed.label}
                  ariaLabel={tr('studio.createPlan.needPlaceholder')}
                  placeholder={tr('studio.createPlan.needPlaceholder')}
                  onChange={setNeedDraft}
                  commitOnBlur={false}
                  onCommit={() => {
                    const label = (needDraft || selectedNeed.label).trim()
                    if (!label) return
                    const group = groups.find((row) => row.id === sel.groupId)
                    const item = group?.items.find((row) => row.id === sel.itemId)
                    const needs = (item?.needs ?? []).map((need) =>
                      need.id === sel.needId ? { ...need, label } : need,
                    )
                    setDraft(setCreatePlanItemNeeds(draft, sel.itemId, needs))
                    setNeedDraft('')
                  }}
                />
              </>
            ) : null}
            {selectedOpinions.map((opinion) => (
              <Button
                key={opinion.id}
                size="sm"
                variant={editingOpinionId === opinion.id ? 'primary' : 'ghost'}
                aria-pressed={editingOpinionId === opinion.id}
                onClick={() => {
                  if (editingOpinionId === opinion.id) {
                    writeOpinions(
                      selectedOpinions.filter((row) => row.id !== opinion.id),
                    )
                    setEditingOpinionId(null)
                    setOpinionDraft('')
                    return
                  }
                  setEditingOpinionId(opinion.id)
                  setOpinionDraft(opinion.label)
                }}
              >
                {opinion.label}
              </Button>
            ))}
            <PlanWrapField
              className="studio-create-plan-add-input"
              value={opinionDraft}
              ariaLabel={tr('studio.createPlan.opinionPlaceholder')}
              placeholder={tr('studio.createPlan.opinionPlaceholder')}
              onChange={setOpinionDraft}
              commitOnBlur={false}
              onCommit={() => addOpinion(opinionDraft)}
            />
          </div>
        </div>
      ) : null}
      {runBarVisible ? (
        <CreatePlanRunBar busy={busy} onRun={handleConfirm} />
      ) : null}
    </section>
  )
}

