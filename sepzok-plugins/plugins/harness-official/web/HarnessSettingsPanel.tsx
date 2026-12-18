import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { listApps } from '../../../src/lib/db'
import type { PocketApp } from '../../../src/types'
import {
  formatInspectorAppLabel,
  inspectorAppPresence,
} from '../../../src/lib/llm/sessionInspector'
import { Field, TextArea, TextInput } from '../../../src/components/Field'
import { HostToast } from '../../../src/components/HostToast'
import { Modal } from '../../../src/components/Modal'
import { SettingsActionRow } from '../../../src/components/SettingsActionRow'
import { SettingsGroup } from '../../../src/components/SettingsGroup'
import { SettingsNavRow } from '../../../src/components/SettingsNavRow'
import { recordAndKeepMessage } from '../../../src/lib/diagnostics/userFacingError.ts'
import { useT } from '../../../src/lib/i18n/react'
import { formatSessionUsageLine } from '../../../src/lib/llm/cost'
import { evolveSessionDelta } from '../../../src/lib/harness/evolve'
import {
  estimateGroomTokenBudget,
  groomHarnessRules,
  type GroomTokenBudget,
} from '../../../src/lib/harness/groom'
import { normalizeRuleAudience } from '../../../src/lib/harness/search'
import {
  deleteHarnessRule,
  deleteHarnessSession,
  getHarnessSession,
  listHarnessRules,
  listHarnessSessions,
  putHarnessRule,
} from '../../../src/lib/harness/store'
import type {
  HarnessChatSession,
  HarnessRule,
  HarnessRuleAudience,
  HarnessRuleCategory,
} from '../../../src/lib/harness/types'
import { parseRuleCategory } from '../../../src/lib/harness/types'

function harnessSessionTitle(
  session: HarnessChatSession,
  appsById: Map<string, PocketApp>,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  const presence = inspectorAppPresence(
    appsById.get(session.appId),
    session.title,
  )
  if (!presence.appDeleted) return session.title
  return formatInspectorAppLabel(presence.appName, true, t)
}

function formatTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString()
  } catch {
    return String(ts)
  }
}

const AUDIENCE_OPTIONS: HarnessRuleAudience[] = ['studio', 'ai-chat', 'shared']
const CATEGORY_ORDER: Array<HarnessRuleCategory | ''> = [
  'skill',
  'preference',
  'constraint',
  '',
]
const CATEGORY_OPTIONS: Array<HarnessRuleCategory | ''> = [
  'skill',
  'preference',
  'constraint',
  '',
]

function audienceLabel(
  t: (key: string) => string,
  audience: HarnessRuleAudience,
): string {
  if (audience === 'studio') return t('settings.harness.rules.audienceStudio')
  if (audience === 'ai-chat') return t('settings.harness.rules.audienceAiChat')
  return t('settings.harness.rules.audienceShared')
}

function categoryLabel(
  t: (key: string) => string,
  category: HarnessRuleCategory | '' | undefined,
): string {
  if (category === 'skill') return t('settings.harness.rules.categorySkill')
  if (category === 'preference') {
    return t('settings.harness.rules.categoryPreference')
  }
  if (category === 'constraint') {
    return t('settings.harness.rules.categoryConstraint')
  }
  return t('settings.harness.rules.categoryUnclassified')
}

function ruleCategoryKey(rule: HarnessRule): HarnessRuleCategory | '' {
  return parseRuleCategory(rule.category) ?? ''
}

function groupRulesByCategory(rules: HarnessRule[]): Array<{
  key: HarnessRuleCategory | ''
  rules: HarnessRule[]
}> {
  const buckets = new Map<HarnessRuleCategory | '', HarnessRule[]>()
  for (const key of CATEGORY_ORDER) buckets.set(key, [])
  for (const rule of rules) {
    const key = ruleCategoryKey(rule)
    buckets.get(key)?.push(rule)
  }
  return CATEGORY_ORDER.filter((key) => (buckets.get(key)?.length ?? 0) > 0).map(
    (key) => ({ key, rules: buckets.get(key) ?? [] }),
  )
}

function AudiencePicker({
  value,
  disabled,
  onChange,
}: {
  value: HarnessRuleAudience
  disabled?: boolean
  onChange: (next: HarnessRuleAudience) => void
}) {
  const t = useT()
  const listId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onDoc = (ev: MouseEvent) => {
      if (!rootRef.current?.contains(ev.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  return (
    <div className="harness-audience-picker" ref={rootRef}>
      <button
        type="button"
        className="harness-audience-trigger"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
      >
        {audienceLabel(t, value)}
      </button>
      {open ? (
        <div
          id={listId}
          className="harness-audience-menu"
          role="listbox"
          aria-label={t('settings.harness.rules.audienceField')}
        >
          {AUDIENCE_OPTIONS.map((opt) => {
            const selected = opt === value
            return (
              <button
                key={opt}
                type="button"
                role="option"
                aria-selected={selected}
                className={`harness-audience-option${selected ? ' is-active' : ''}`}
                onClick={() => {
                  onChange(opt)
                  setOpen(false)
                }}
              >
                {audienceLabel(t, opt)}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}

function CategoryPicker({
  value,
  disabled,
  onChange,
}: {
  value: HarnessRuleCategory | ''
  disabled?: boolean
  onChange: (next: HarnessRuleCategory | '') => void
}) {
  const t = useT()
  const listId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onDoc = (ev: MouseEvent) => {
      if (!rootRef.current?.contains(ev.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  return (
    <div className="harness-audience-picker" ref={rootRef}>
      <button
        type="button"
        className="harness-audience-trigger"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
      >
        {categoryLabel(t, value)}
      </button>
      {open ? (
        <div
          id={listId}
          className="harness-audience-menu"
          role="listbox"
          aria-label={t('settings.harness.rules.categoryField')}
        >
          {CATEGORY_OPTIONS.map((opt) => {
            const selected = opt === value
            return (
              <button
                key={opt || 'unclassified'}
                type="button"
                role="option"
                aria-selected={selected}
                className={`harness-audience-option${selected ? ' is-active' : ''}`}
                onClick={() => {
                  onChange(opt)
                  setOpen(false)
                }}
              >
                {categoryLabel(t, opt)}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}

export type HarnessSettingsSection = 'hub' | 'rules' | 'sessions'
export type HarnessNavSection = Exclude<HarnessSettingsSection, 'hub'>

interface HarnessSettingsPanelProps {
  section?: HarnessSettingsSection
  onNavigate?: (section: HarnessNavSection) => void
}

export function HarnessSettingsPanel({
  section = 'hub',
  onNavigate,
}: HarnessSettingsPanelProps) {
  const t = useT()
  const fail = (err: unknown, fallback = '') =>
    recordAndKeepMessage(err, fallback, { kind: 'host', tags: ['settings', 'harness'] })
  const [rules, setRules] = useState<HarnessRule[]>([])
  const [sessions, setSessions] = useState<HarnessChatSession[]>([])
  const [appsById, setAppsById] = useState<Map<string, PocketApp>>(
    () => new Map(),
  )
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busyId, setBusyId] = useState('')
  const [editId, setEditId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editBody, setEditBody] = useState('')
  const [editAudience, setEditAudience] = useState<HarnessRuleAudience>('shared')
  const [editCategory, setEditCategory] = useState<HarnessRuleCategory | ''>('')
  const [groomOpen, setGroomOpen] = useState(false)
  const [groomBudget, setGroomBudget] = useState<GroomTokenBudget | null>(null)
  const [grooming, setGrooming] = useState(false)

  const reload = useCallback(async () => {
    const [r, s, apps] = await Promise.all([
      listHarnessRules(),
      listHarnessSessions(),
      listApps(),
    ])
    setRules(r)
    setSessions(s)
    setAppsById(new Map(apps.map((app) => [app.id, app])))
  }, [])

  useEffect(() => {
    void reload().catch((err) => {
      setError(fail(err))
    })
  }, [reload])

  const startEdit = (rule: HarnessRule) => {
    setEditId(rule.id)
    setEditTitle(rule.title)
    setEditBody(rule.body)
    setEditAudience(normalizeRuleAudience(rule, sessions))
    setEditCategory(parseRuleCategory(rule.category) ?? '')
    setError('')
    setMessage('')
  }

  const saveEdit = async () => {
    if (!editId) return
    setBusyId(editId)
    setError('')
    try {
      const prev = rules.find((r) => r.id === editId)
      if (!prev) throw new Error(t('settings.harness.err.ruleMissing'))
      const next: HarnessRule = {
        ...prev,
        title: editTitle.trim() || prev.title,
        body: editBody.trim() || prev.body,
        audience: editAudience,
        updatedAt: Date.now(),
      }
      if (editCategory) next.category = editCategory
      else delete next.category
      await putHarnessRule(next)
      setEditId(null)
      setMessage(t('settings.harness.msg.saved'))
      await reload()
    } catch (err) {
      setError(fail(err))
    } finally {
      setBusyId('')
    }
  }

  const toggleEnabled = async (rule: HarnessRule) => {
    setBusyId(rule.id)
    setError('')
    try {
      await putHarnessRule({
        ...rule,
        enabled: !rule.enabled,
        updatedAt: Date.now(),
      })
      await reload()
    } catch (err) {
      setError(fail(err))
    } finally {
      setBusyId('')
    }
  }

  const removeRule = async (id: string) => {
    setBusyId(id)
    setError('')
    try {
      await deleteHarnessRule(id)
      if (editId === id) setEditId(null)
      setMessage(t('settings.harness.msg.deleted'))
      await reload()
    } catch (err) {
      setError(fail(err))
    } finally {
      setBusyId('')
    }
  }

  const reEvolve = async (sessionId: string) => {
    setBusyId(sessionId)
    setError('')
    setMessage('')
    try {
      const session = await getHarnessSession(sessionId)
      if (!session) throw new Error(t('settings.harness.err.sessionMissing'))
      const result = await evolveSessionDelta(session)
      if (result.error) {
        setError(fail(result.error))
      } else if (!result.analyzed) {
        setMessage(t('settings.harness.msg.noDelta'))
      } else {
        setMessage(
          result.addedOrMerged > 0
            ? t('settings.harness.msg.evolved', { count: result.addedOrMerged })
            : t('settings.harness.msg.analyzedNone'),
        )
      }
      await reload()
    } catch (err) {
      setError(fail(err))
    } finally {
      setBusyId('')
    }
  }

  const removeSession = async (id: string) => {
    setBusyId(id)
    try {
      await deleteHarnessSession(id)
      setMessage(t('settings.harness.msg.sessionDeleted'))
      await reload()
    } catch (err) {
      setError(fail(err))
    } finally {
      setBusyId('')
    }
  }

  const openGroom = async () => {
    if (rules.length === 0 || busyId || grooming) return
    setError('')
    setMessage('')
    try {
      const latest = await listHarnessRules()
      if (latest.length === 0) {
        setRules([])
        return
      }
      setGroomBudget(estimateGroomTokenBudget(latest))
      setGroomOpen(true)
    } catch (err) {
      setError(fail(err))
    }
  }

  const runGroom = async () => {
    if (grooming) return
    setGrooming(true)
    setError('')
    setMessage('')
    try {
      const result = await groomHarnessRules()
      if (result.error) {
        setError(fail(result.error))
      } else {
        setEditId(null)
        setMessage(
          t('settings.harness.msg.groomed', {
            kept: result.kept,
            merged: result.merged,
            dropped: result.dropped,
          }),
        )
        setGroomOpen(false)
        setGroomBudget(null)
      }
      await reload()
    } catch (err) {
      setError(fail(err))
    } finally {
      setGrooming(false)
    }
  }

  const banners = (
    <>
      <HostToast message={message} onDismiss={() => setMessage('')} />
      <HostToast
        message={error}
        tone="error"
        onDismiss={() => setError('')}
      />
    </>
  )

  if (section === 'hub') {
    return (
      <div className="settings-stack harness-settings">
        {banners}
        <SettingsGroup
          title={t('settings.harness.about')}
          hint={t('settings.harness.hint')}
        >
          <SettingsNavRow
            title={t('settings.page.harness.rules')}
            preview={t('settings.harness.rules.title', { count: rules.length })}
            onClick={() => onNavigate?.('rules')}
          />
          <SettingsNavRow
            title={t('settings.page.harness.sessions')}
            preview={t('settings.harness.sessions.title', {
              count: sessions.length,
            })}
            onClick={() => onNavigate?.('sessions')}
          />
        </SettingsGroup>
      </div>
    )
  }

  if (section === 'rules') {
    const groups = groupRulesByCategory(rules)
    return (
      <div className="settings-stack harness-settings">
        {banners}
        {rules.length === 0 ? (
          <SettingsGroup footer={t('settings.harness.rules.empty')} />
        ) : (
          <>
            <SettingsGroup>
              <SettingsActionRow
                title={t('settings.harness.rules.groom')}
                disabled={Boolean(busyId) || grooming}
                busy={grooming}
                busyLabel={t('settings.common.loading')}
                onClick={() => void openGroom()}
              />
            </SettingsGroup>
            {groups.map((group) => (
              <div key={group.key || 'unclassified'}>
                <h2 className="settings-group-title">
                  {categoryLabel(t, group.key)}
                </h2>
                {group.rules.map((rule) => {
                  const audience = normalizeRuleAudience(rule, sessions)
                  const category = ruleCategoryKey(rule)
                  return (
                    <SettingsGroup
                      key={rule.id}
                      title={rule.title}
                      footer={`${categoryLabel(t, category)} · ${audienceLabel(t, audience)} · ${t(
                        'settings.harness.rules.statusLine',
                        {
                          status: rule.enabled
                            ? t('settings.harness.rules.statusEnabled')
                            : t('settings.harness.rules.statusDisabled'),
                          time: formatTime(rule.updatedAt),
                        },
                      )}`}
                    >
                      <SettingsActionRow
                        title={
                          rule.enabled
                            ? t('settings.common.disable')
                            : t('settings.common.enable')
                        }
                        disabled={Boolean(busyId) || grooming}
                        onClick={() => void toggleEnabled(rule)}
                      />
                      <SettingsActionRow
                        title={t('settings.common.edit')}
                        disabled={Boolean(busyId) || grooming}
                        onClick={() => startEdit(rule)}
                      />
                      {editId === rule.id ? (
                        <>
                          <Field label={t('settings.harness.rules.titleField')}>
                            <TextInput
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                            />
                          </Field>
                          <Field
                            label={t('settings.harness.rules.categoryField')}
                          >
                            <CategoryPicker
                              value={editCategory}
                              disabled={busyId === rule.id || grooming}
                              onChange={setEditCategory}
                            />
                          </Field>
                          <Field
                            label={t('settings.harness.rules.audienceField')}
                          >
                            <AudiencePicker
                              value={editAudience}
                              disabled={busyId === rule.id || grooming}
                              onChange={setEditAudience}
                            />
                          </Field>
                          <Field label={t('settings.harness.rules.bodyField')}>
                            <TextArea
                              value={editBody}
                              onChange={(e) => setEditBody(e.target.value)}
                              rows={4}
                            />
                          </Field>
                          <SettingsActionRow
                            title={t('settings.common.save')}
                            disabled={grooming}
                            busy={busyId === rule.id}
                            busyLabel={t('settings.common.loading')}
                            onClick={() => void saveEdit()}
                          />
                          <SettingsActionRow
                            title={t('settings.common.cancel')}
                            disabled={grooming}
                            onClick={() => setEditId(null)}
                          />
                        </>
                      ) : (
                        <p className="settings-section-preview">{rule.body}</p>
                      )}
                      <SettingsActionRow
                        title={t('settings.common.delete')}
                        danger
                        disabled={Boolean(busyId) || grooming}
                        onClick={() => void removeRule(rule.id)}
                      />
                    </SettingsGroup>
                  )
                })}
              </div>
            ))}
          </>
        )}
        {groomOpen && groomBudget ? (
          <Modal
            title={t('settings.harness.rules.groomConfirmTitle')}
            confirmLabel={t('settings.harness.rules.groomConfirmAction')}
            busy={grooming}
            onConfirm={() => void runGroom()}
            onCancel={() => {
              if (grooming) return
              setGroomOpen(false)
              setGroomBudget(null)
            }}
          >
            <p>
              {t('settings.harness.rules.groomConfirmBody', {
                input: groomBudget.inputTokens,
                output: groomBudget.outputTokens,
              })}
            </p>
          </Modal>
        ) : null}
      </div>
    )
  }

  return (
    <div className="settings-stack harness-settings">
      {banners}
      {sessions.length === 0 ? (
        <SettingsGroup footer={t('settings.harness.sessions.empty')} />
      ) : (
        sessions.map((s) => {
            const pending = Math.max(0, s.messages.length - s.analyzedThrough)
            return (
              <SettingsGroup
                key={s.id}
                title={harnessSessionTitle(s, appsById, t)}
                footer={`${t('settings.harness.sessions.meta', {
                  source: s.source,
                  status: s.status,
                  messages: s.messages.length,
                  through: s.analyzedThrough,
                })}${
                  pending > 0
                    ? t('settings.harness.sessions.pending', { pending })
                    : ''
                } · ${formatTime(s.updatedAt)}${
                  s.usage ? ` · ${formatSessionUsageLine(s.usage)}` : ''
                }${s.model ? ` · ${s.model}` : ''}`}
              >
                    {pending > 0 ? (
                      <SettingsActionRow
                        title={t('settings.harness.sessions.reEvolve')}
                        busy={busyId === s.id}
                        busyLabel={t('settings.common.loading')}
                        onClick={() => void reEvolve(s.id)}
                      />
                    ) : null}
                    <SettingsActionRow
                      title={t('settings.common.delete')}
                      danger
                      disabled={busyId === s.id}
                      onClick={() => void removeSession(s.id)}
                    />
              </SettingsGroup>
            )
          })
      )}
    </div>
  )
}
