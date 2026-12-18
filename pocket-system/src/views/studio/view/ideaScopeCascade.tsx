import type { ReactNode } from 'react'
import { Button } from '../../../components/Button'
import { PointsGateNotice } from '../../../components/PointsGateNotice.tsx'
import type { PointsGateSnapshot } from '../../../lib/cloud/pointsGate.ts'
import { mixIdeaCardParts } from '../../../lib/createGuide/brainstormKeywords.ts'
import { ideaAppActionChipId } from '../../../lib/createGuide/ideaAppActions.ts'
import { PROVIDE_ACTIONS_ID } from '../../../lib/createGuide/ideaCapabilities'
import { getLocale } from '../../../lib/i18n/runtime.ts'
import { ideaPlaceholderTitle } from '../../../lib/studio/createImTurns.ts'
import { ideaTitleFromCard } from '../../../lib/studio/createImTurns.ts'
import { ideaGoalFromCard } from '../../../lib/studio/createImTurns.ts'

export function buildIdeaScopeCascade(p: Record<string, any>): ReactNode {
  const {
    addCustomSparkWord,
    categoryChips,
    clearIdeaScopePick,
    clearSparkDirection,
    clearSparkIdeas,
    collapseIdeaScopeMulti,
    createImWorking,
    exampleChips,
    hasInspireBoard,
    ideaBusy,
    ideaScopeActionGroups,
    ideaScopeCapGroupChips,
    ideaScopeMulti,
    ideaScopeMultiRef,
    ideaScopeOpenGroup,
    ideaScopePickRows,
    ideaScopePrefDimChips,
    ideaScopePrefDimId,
    ideaScopePrefOptionChips,
    ideaScopeTab,
    ideaWorkbench,
    inspireBoardCards,
    inspireIdeasPaneRef,
    inspirePanelOpen,
    inspirePick,
    jumpIdeaScopePick,
    prefChips,
    renderCreateImAction,
    runBrainstorm,
    selectInspireMix,
    selectInspirePreview,
    selectedSparkWords,
    setIdeaScopeMulti,
    setIdeaScopeTab,
    setSparkAddEditing,
    setSparkCustomDraft,
    showChildChoice,
    showChoicePanel,
    showIdeaScopeBar,
    showParentChoice,
    sparkAddEditing,
    sparkBoard,
    sparkBurst,
    sparkBusy,
    sparkCustomDraft,
    sparkError,
    sparkPointsBlock,
    app,
    onGoSettings,
    toggleSparkWord,
    topicChips,
    topicGroupLabel,
    tr,
  } = p
  const scopeCascade = showChoicePanel ? (
            <div
              className={[
                'studio-create-im-cascade',
                ideaWorkbench ? 'is-kit' : '',
                showIdeaScopeBar ? 'has-scope-tabs' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {showIdeaScopeBar ? (
                <div
                  className="studio-create-im-scope-picks"
                  aria-label={tr('studio.createIm.scopeTabs')}
                >
                  {ideaScopePickRows.map((group) => (
                    <div
                      key={group.kind}
                      className="studio-create-im-scope-pick-group"
                      data-kind={group.kind}
                    >
                      <span className="studio-create-im-scope-pick-kicker">
                        {tr(
                          group.kind === 'purpose'
                            ? 'studio.createIm.scopeTab.categories'
                            : group.kind === 'capability'
                              ? 'studio.createIm.scopeTab.capabilities'
                              : group.kind === 'action'
                                ? 'studio.createIm.scopeTab.actions'
                                : 'studio.createIm.scopeTab.prefs',
                        )}
                      </span>
                      {group.chips.map((pick) => (
                        <span
                          key={pick.key}
                          className={
                            pick.bundle
                              ? 'studio-create-im-scope-pick is-bundle'
                              : 'studio-create-im-scope-pick'
                          }
                        >
                          {pick.parentLabel ? (
                            <>
                              <span className="studio-create-im-scope-pick-parent">
                                {pick.parentLabel}
                              </span>
                              <span
                                className="studio-create-im-scope-pick-sep"
                                aria-hidden="true"
                              >
                                /
                              </span>
                            </>
                          ) : null}
                          <button
                            type="button"
                            className="studio-create-im-scope-pick-go"
                            onClick={() => jumpIdeaScopePick(pick)}
                          >
                            {pick.label}
                          </button>
                          {pick.removable ? (
                            <button
                              type="button"
                              className="studio-create-im-scope-pick-clear"
                              aria-label={`${tr('studio.createIm.scopePick.clear')} ${
                                pick.parentLabel
                                  ? `${pick.parentLabel} ${pick.label}`
                                  : pick.label
                              }`}
                              onClick={() => clearIdeaScopePick(pick)}
                            >
                              <span aria-hidden="true">×</span>
                            </button>
                          ) : null}
                        </span>
                      ))}
                    </div>
                  ))}
                </div>
              ) : null}
              {showIdeaScopeBar ? (
                <div className="studio-create-im-scope-head">
                  <div
                    className="studio-create-im-scope-tabs"
                    role="tablist"
                    aria-label={tr('studio.createIm.scopeTabs')}
                  >
                    {!ideaWorkbench ? (
                    <button
                      type="button"
                      role="tab"
                      className="studio-create-im-scope-tab"
                      aria-selected={ideaScopeTab === 'theme'}
                      onClick={() => setIdeaScopeTab('theme')}
                    >
                      {tr('studio.createIm.scopeTab.theme')}
                    </button>
                    ) : null}
                    <button
                      type="button"
                      role="tab"
                      className="studio-create-im-scope-tab"
                      aria-selected={ideaScopeTab === 'capability'}
                      onClick={() => setIdeaScopeTab('capability')}
                    >
                      {tr('studio.createIm.scopeTab.capabilities')}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      className="studio-create-im-scope-tab"
                      aria-selected={ideaScopeTab === 'actions'}
                      onClick={() => setIdeaScopeTab('actions')}
                    >
                      {tr('studio.createIm.scopeTab.actions')}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      className="studio-create-im-scope-tab"
                      aria-selected={ideaScopeTab === 'prefs'}
                      onClick={() => setIdeaScopeTab('prefs')}
                    >
                      {tr('studio.createIm.scopeTab.prefs')}
                    </button>
                  </div>
                  {ideaScopeTab === 'theme' ||
                  ideaScopeTab === 'capability' ||
                  ideaScopeTab === 'actions' ? (
                    <button
                      type="button"
                      className="studio-create-im-multi"
                      aria-pressed={ideaScopeMulti}
                      onClick={() => {
                        const next = !ideaScopeMulti
                        ideaScopeMultiRef.current = next
                        setIdeaScopeMulti(next)
                        if (!next) collapseIdeaScopeMulti()
                      }}
                    >
                      {tr('studio.createIm.multiSelect')}
                    </button>
                  ) : null}
                </div>
              ) : null}
              <div
                className={
                  showIdeaScopeBar
                    ? ideaWorkbench
                      ? 'studio-create-im-scope-body'
                      : 'studio-create-im-scope-body has-lower'
                    : undefined
                }
              >
                {!showIdeaScopeBar ? (
                  <>
                    {showParentChoice ? (
                      <div
                        className="studio-create-im-choice"
                        aria-label={tr('studio.createIm.scopeTab.categories')}
                      >
                        {categoryChips.map(renderCreateImAction)}
                      </div>
                    ) : null}
                    {showChildChoice ? (
                      <div
                        className="studio-create-im-choice is-child"
                        aria-label={topicGroupLabel || undefined}
                      >
                        {topicGroupLabel ? (
                          <p className="studio-create-im-choice-title">
                            {topicGroupLabel}
                          </p>
                        ) : null}
                        {topicChips.map(renderCreateImAction)}
                      </div>
                    ) : null}
                  </>
                ) : (
                  <>
                    <div className="studio-create-im-scope-upper">
                      {ideaScopeTab === 'theme' ? (
                        <div
                          className={
                            sparkBusy
                              ? 'studio-create-im-spark is-busy'
                              : 'studio-create-im-spark'
                          }
                        >
                          <div
                            className="studio-create-im-spark-fixed"
                            aria-label={tr(
                              'studio.createIm.sparkDirection.fixed',
                            )}
                          >
                            <p className="studio-create-im-spark-section-title">
                              {tr('studio.createIm.sparkDirection.fixed')}
                            </p>
                            {showParentChoice ? (
                              <div
                                className="studio-create-im-choice"
                                aria-label={tr(
                                  'studio.createIm.scopeTab.categories',
                                )}
                              >
                                {categoryChips.map(renderCreateImAction)}
                              </div>
                            ) : null}
                            {showChildChoice ? (
                              <div
                                className="studio-create-im-choice is-child"
                                aria-label={topicGroupLabel || undefined}
                              >
                                {topicGroupLabel ? (
                                  <p className="studio-create-im-choice-title">
                                    {topicGroupLabel}
                                  </p>
                                ) : null}
                                {topicChips.map(renderCreateImAction)}
                              </div>
                            ) : null}
                          </div>
                          {inspirePanelOpen &&
                          (sparkBoard.parts.length > 0 ||
                            sparkBusy ||
                            sparkAddEditing) ? (
                          <div
                            className="studio-create-im-spark-random"
                            aria-label={tr(
                              'studio.createIm.sparkDirection.random',
                            )}
                          >
                            <div className="studio-create-im-spark-head">
                              <div className="studio-create-im-spark-toolbar-start">
                                <p className="studio-create-im-spark-section-title">
                                  {tr('studio.createIm.sparkDirection.random')}
                                </p>
                                {sparkBusy ? (
                                  <span className="studio-create-im-choice-title">
                                    {tr('studio.createIm.brainstormBusy')}
                                  </span>
                                ) : null}
                              </div>
                              {sparkBoard.parts.length > 0 ? (
                                <button
                                  type="button"
                                  className="studio-create-im-spark-clear"
                                  disabled={createImWorking || sparkBusy}
                                  onClick={clearSparkDirection}
                                >
                                  {tr('studio.createIm.sparkClear')}
                                </button>
                              ) : null}
                            </div>
                            {sparkPointsBlock ? (
                              <PointsGateNotice
                                snapshot={sparkPointsBlock as PointsGateSnapshot}
                                appId={app?.id ?? null}
                                onGoSettings={onGoSettings}
                              />
                            ) : sparkError ? (
                              <div
                                className="studio-create-im-spark-fail"
                                role="alert"
                              >
                                <span className="studio-create-im-choice-title">
                                  {sparkError}
                                </span>
                                <button
                                  type="button"
                                  className="studio-create-im-spark-retry"
                                  disabled={createImWorking || sparkBusy}
                                  onClick={runBrainstorm}
                                >
                                  {tr('studio.createIm.sparkRetry')}
                                </button>
                              </div>
                            ) : null}
                            {sparkBoard.parts.length || sparkAddEditing ? (
                            <div
                              key={`parts-${sparkBurst}`}
                              className="studio-create-im-spark-pane studio-create-im-spark-parts"
                            >
                              {sparkBurst ? (
                                <span
                                  className="studio-create-im-spark-flash"
                                  aria-hidden="true"
                                />
                              ) : null}
                              <div
                                className="studio-create-im-choice studio-create-im-spark-words"
                                role="list"
                                aria-label={tr(
                                  'studio.createIm.brainstormParts',
                                )}
                              >
                                {sparkBoard.parts.map((word, index) => {
                                  const on = selectedSparkWords.has(word)
                                  return (
                                    <Button
                                      key={word}
                                      size="sm"
                                      variant="ghost"
                                      role="listitem"
                                      className={
                                        on
                                          ? 'studio-create-im-spark-chip is-on'
                                          : 'studio-create-im-spark-chip'
                                      }
                                      style={{
                                        animationDelay: `${index * 28}ms`,
                                      }}
                                      aria-pressed={on}
                                      disabled={createImWorking}
                                      onClick={() => toggleSparkWord(word)}
                                    >
                                      {word}
                                    </Button>
                                  )
                                })}
                                {sparkAddEditing ? (
                                  <div
                                    className="studio-create-im-spark-chip is-add is-editing"
                                    role="listitem"
                                  >
                                    <input
                                      className="studio-create-im-spark-add-input"
                                      value={sparkCustomDraft}
                                      autoFocus
                                      onChange={(e) =>
                                        setSparkCustomDraft(e.target.value)
                                      }
                                      onKeyDown={(e) => {
                                        if (e.key === 'Escape') {
                                          e.preventDefault()
                                          setSparkCustomDraft('')
                                          setSparkAddEditing(false)
                                          return
                                        }
                                        if (e.key !== 'Enter') return
                                        e.preventDefault()
                                        addCustomSparkWord()
                                      }}
                                      onBlur={() => {
                                        if (!sparkCustomDraft.trim()) {
                                          setSparkAddEditing(false)
                                        }
                                      }}
                                      placeholder={tr(
                                        'studio.createIm.sparkAddPlaceholder',
                                      )}
                                      aria-label={tr(
                                        'studio.createIm.sparkAddPlaceholder',
                                      )}
                                      disabled={createImWorking}
                                    />
                                  </div>
                                ) : sparkBoard.parts.length ? (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    role="listitem"
                                    className="studio-create-im-spark-chip is-add"
                                    aria-label={tr('studio.createIm.sparkAdd')}
                                    disabled={createImWorking}
                                    onClick={() => setSparkAddEditing(true)}
                                  >
                                    +
                                  </Button>
                                ) : null}
                              </div>
                            </div>
                            ) : null}
                          </div>
                          ) : null}
                        </div>
                      ) : ideaScopeTab === 'capability' ? (
                        <>
                          <div
                            className="studio-create-im-choice"
                            aria-label={tr(
                              'studio.createIm.scopeTab.capabilities',
                            )}
                          >
                            {ideaScopeCapGroupChips.map(renderCreateImAction)}
                          </div>
                          {ideaScopeOpenGroup ? (
                            <div
                              className="studio-create-im-group"
                              data-group={ideaScopeOpenGroup.id}
                            >
                              {ideaScopeOpenGroup.lanes.map(({ lane, chips }) => (
                                <div
                                  key={lane}
                                  className="studio-create-im-lane is-child"
                                  data-lane={lane}
                                  aria-label={tr(
                                    `studio.createIm.capabilityLane.${lane}`,
                                  )}
                                >
                                  <p className="studio-create-im-lane-title">
                                    {tr(
                                      `studio.createIm.capabilityLane.${lane}`,
                                    )}
                                  </p>
                                  <div className="studio-create-im-choice">
                                    {chips.map(renderCreateImAction)}
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : null}
                        </>
                      ) : ideaScopeTab === 'actions' ? (
                        <>
                          <div
                            className="studio-create-im-choice"
                            aria-label={tr(
                              'studio.createIm.capability.provide_actions',
                            )}
                          >
                            {renderCreateImAction({
                              id: `cap:${PROVIDE_ACTIONS_ID}`,
                              label: tr(
                                'studio.createIm.capability.provide_actions',
                              ),
                            })}
                          </div>
                          {ideaScopeActionGroups.length === 0 ? (
                            <p className="studio-create-im-choice-title">
                              {tr('studio.createIm.actions.empty')}
                            </p>
                          ) : (
                            ideaScopeActionGroups.map((group) => (
                              <div
                                key={group.appId}
                                className="studio-create-im-group"
                                data-group={group.appId}
                              >
                                <p className="studio-create-im-lane-title">
                                  {group.appName}
                                </p>
                                <div
                                  className="studio-create-im-choice"
                                  aria-label={group.appName}
                                >
                                  {group.actions.map((action) =>
                                    renderCreateImAction({
                                      id: ideaAppActionChipId(action.key),
                                      label: action.label,
                                    }),
                                  )}
                                </div>
                              </div>
                            ))
                          )}
                        </>
                      ) : (
                        <>
                          <div
                            className="studio-create-im-choice"
                            aria-label={tr('studio.createIm.scopeTab.prefs')}
                          >
                            {ideaScopePrefDimChips.map(renderCreateImAction)}
                          </div>
                          {ideaScopePrefOptionChips.length > 0 ? (
                            <div
                              className="studio-create-im-choice is-child"
                              aria-label={
                                ideaScopePrefDimId
                                  ? tr(
                                      `studio.createPrefs.dim.${ideaScopePrefDimId}`,
                                    )
                                  : undefined
                              }
                            >
                              {ideaScopePrefOptionChips.map(renderCreateImAction)}
                            </div>
                          ) : null}
                        </>
                      )}
                      {prefChips.length > 0 ? (
                        <div className="studio-create-im-choice">
                          {prefChips.map(renderCreateImAction)}
                        </div>
                      ) : null}
                      {exampleChips.length > 0 ? (
                        <div className="studio-create-im-choice">
                          {exampleChips.map(renderCreateImAction)}
                        </div>
                      ) : null}
                    </div>
                    {!ideaWorkbench ? (
                    <div className="studio-create-im-scope-lower">
                      {inspirePanelOpen &&
                      (hasInspireBoard || ideaBusy || sparkBusy) ? (
                        <div
                          key={`ideas-${sparkBurst}`}
                          className="studio-create-im-spark-pane studio-create-im-spark-mixes"
                          data-testid="create-inspire-ideas"
                        >
                          <div className="studio-create-im-spark-ideas-bar">
                            <p className="studio-create-im-choice-title">
                              {tr('studio.createIm.brainstormMixes')}
                            </p>
                            {hasInspireBoard ? (
                              <button
                                type="button"
                                className="studio-create-im-spark-clear"
                                disabled={createImWorking || ideaBusy || sparkBusy}
                                onClick={clearSparkIdeas}
                              >
                                {tr('studio.createIm.sparkClear')}
                              </button>
                            ) : null}
                          </div>
                          <div
                            ref={inspireIdeasPaneRef}
                            className="studio-create-im-spark-mix-list"
                            role="list"
                            aria-label={tr('studio.createIm.brainstormMixes')}
                          >
                            {ideaBusy || sparkBusy ? (
                              <div
                                className="studio-create-im-spark-mix-card is-loading"
                                role="status"
                              >
                                <span className="studio-create-im-spark-mix-title">
                                  {ideaBusy
                                    ? ideaPlaceholderTitle(
                                        getLocale() === 'en' ? 'en' : 'zh-CN',
                                      )
                                    : tr('studio.createIm.brainstormBusy')}
                                </span>
                              </div>
                            ) : null}
                            {inspireBoardCards.map((row, index) => {
                              if (row.source === 'lucky') {
                                const text = row.text.trim()
                                if (!text) return null
                                const on = inspirePick === row.id
                                return (
                                  <button
                                    key={row.id}
                                    type="button"
                                    role="listitem"
                                    className={
                                      on
                                        ? 'studio-create-im-spark-mix-card is-on'
                                        : 'studio-create-im-spark-mix-card'
                                    }
                                    aria-pressed={on}
                                    disabled={createImWorking}
                                    onClick={() => selectInspirePreview(row.id)}
                                  >
                                    <span className="studio-create-im-spark-mix-title">
                                      {ideaTitleFromCard(text)}
                                    </span>
                                    {ideaGoalFromCard(text) ? (
                                      <span className="studio-create-im-spark-mix-body">
                                        {ideaGoalFromCard(text)}
                                      </span>
                                    ) : null}
                                  </button>
                                )
                              }
                              const card = mixIdeaCardParts({
                                mix: row.mix,
                                idea: row.idea,
                              })
                              if (!card) return null
                              const on = inspirePick === row.mix
                              return (
                                <button
                                  key={row.id}
                                  type="button"
                                  role="listitem"
                                  className={
                                    on
                                      ? 'studio-create-im-spark-mix-card is-on'
                                      : 'studio-create-im-spark-mix-card'
                                  }
                                  style={{
                                    animationDelay: `${index * 28}ms`,
                                  }}
                                  aria-pressed={on}
                                  disabled={createImWorking}
                                  onClick={() => selectInspireMix(row.mix)}
                                >
                                  <span className="studio-create-im-spark-mix-title">
                                    {card.title}
                                  </span>
                                  <span className="studio-create-im-spark-mix-body">
                                    {card.body}
                                  </span>
                                </button>
                              )
                            })}
                          </div>
                        </div>
                      ) : null}
                    </div>
                    ) : null}
                  </>
                )}
              </div>
            </div>
    ) : null

  return scopeCascade
}
