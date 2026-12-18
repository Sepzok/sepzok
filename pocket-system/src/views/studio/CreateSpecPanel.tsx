import { useEffect, useState } from 'react'
import { useT } from '../../lib/i18n/react'
import type { AppSpec } from '../../lib/studio/appSpec.ts'
import { applyAppSpecPatch } from '../../lib/studio/appSpec.ts'
import {
  createPlanQuoteMatches,
  type CreatePlanQuote,
} from '../../lib/studio/createPlanQuote.ts'
import { PlanWrapField } from './CreatePlanPanel'

export function CreateSpecPanel({
  spec,
  onChange,
  readOnly = false,
  onSelect,
  selected,
}: {
  spec: AppSpec | null | undefined
  onChange?: (next: AppSpec) => void
  readOnly?: boolean
  onSelect?: (quote: CreatePlanQuote) => void
  selected?: CreatePlanQuote | null
}) {
  const tr = useT()
  const [purpose, setPurpose] = useState(spec?.purpose || '')
  const [featureDraft, setFeatureDraft] = useState('')
  const quoteable = Boolean(readOnly && onSelect)

  useEffect(() => {
    setPurpose(spec?.purpose || '')
  }, [spec?.purpose])

  const write = (patch: Parameters<typeof applyAppSpecPatch>[1]) => {
    if (readOnly || !onChange) return
    const next = applyAppSpecPatch(spec, patch)
    if (next) onChange(next)
  }

  const quote = (next: CreatePlanQuote) => {
    onSelect?.(next)
  }

  const hasBody = Boolean(spec?.name || spec?.purpose || spec?.features?.length || spec?.outOfScope?.length)

  return (
    <section
      className={`studio-create-plan${readOnly ? ' is-readonly' : ''}`}
      aria-label={tr('studio.createPlan.spec')}
      data-testid="create-spec-panel"
    >
      {!hasBody ? (
        <p className="studio-create-plan-empty">{tr('studio.createPlan.specEmpty')}</p>
      ) : spec?.name ? (
        <p className="studio-create-plan-goal-title">{spec.name}</p>
      ) : null}
      {readOnly ? (
        purpose ? (
          quoteable ? (
            <button
              type="button"
              className={`studio-create-plan-group-desc${
                createPlanQuoteMatches(selected, 'spec', { kind: 'specPurpose' })
                  ? ' is-selected'
                  : ''
              }`}
              onClick={() =>
                quote({
                  source: 'spec',
                  label: purpose,
                  target: { kind: 'specPurpose' },
                })
              }
            >
              {purpose}
            </button>
          ) : (
            <p className="studio-create-plan-group-desc">{purpose}</p>
          )
        ) : null
      ) : (
        <PlanWrapField
          className="studio-create-plan-group-desc"
          value={purpose}
          ariaLabel={tr('studio.createPlan.descriptionLabel')}
          placeholder={tr('studio.createPlan.descriptionLabel')}
          onChange={setPurpose}
          onCommit={() => write({ purpose })}
        />
      )}
      {spec?.features?.length ? (
        <ol className="studio-create-plan-list" aria-label={tr('studio.createPlan.spec')}>
          {spec.features.map((row, index) => (
            <li
              key={`${index}:${row}`}
              className={`studio-create-plan-item${
                createPlanQuoteMatches(selected, 'spec', {
                  kind: 'specFeature',
                  index: index + 1,
                })
                  ? ' is-selected'
                  : ''
              }`}
              data-status="done"
            >
              <span className="studio-create-plan-check is-done" aria-hidden />
              {quoteable ? (
                <button
                  type="button"
                  className="studio-create-plan-item-label"
                  onClick={() =>
                    quote({
                      source: 'spec',
                      label: row,
                      target: { kind: 'specFeature', index: index + 1 },
                    })
                  }
                >
                  {row}
                </button>
              ) : (
                <span className="studio-create-plan-item-label">{row}</span>
              )}
            </li>
          ))}
        </ol>
      ) : null}
      {!readOnly ? (
        <div className="studio-create-plan-item studio-create-plan-add-row">
          <span className="studio-create-plan-check is-add" aria-hidden />
          <PlanWrapField
            className="studio-create-plan-add-input"
            value={featureDraft}
            ariaLabel={tr('studio.createPlan.addItemPlaceholder')}
            placeholder={tr('studio.createPlan.addItemPlaceholder')}
            onChange={setFeatureDraft}
            commitOnBlur={false}
            onCommit={() => {
              const label = featureDraft.trim()
              if (!label) return
              write({ features: [...(spec?.features || []), label] })
              setFeatureDraft('')
            }}
          />
        </div>
      ) : null}
      {spec?.outOfScope?.length ? (
        <ol
          className="studio-create-plan-list"
          aria-label={tr('studio.createPlan.outOfScope')}
        >
          {spec.outOfScope.map((row, index) => (
            <li
              key={`${index}:${row}`}
              className={`studio-create-plan-item${
                createPlanQuoteMatches(selected, 'spec', {
                  kind: 'specOutOfScope',
                  index: index + 1,
                })
                  ? ' is-selected'
                  : ''
              }`}
              data-status="dropped"
            >
              <span className="studio-create-plan-check is-skipped" aria-hidden />
              {quoteable ? (
                <button
                  type="button"
                  className="studio-create-plan-item-label"
                  onClick={() =>
                    quote({
                      source: 'spec',
                      label: row,
                      target: { kind: 'specOutOfScope', index: index + 1 },
                    })
                  }
                >
                  {row}
                </button>
              ) : (
                <span className="studio-create-plan-item-label">{row}</span>
              )}
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  )
}
