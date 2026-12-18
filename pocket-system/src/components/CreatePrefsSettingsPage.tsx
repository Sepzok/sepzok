import { useEffect, useState } from 'react'
import { SettingsChoiceRow } from './SettingsChoiceRow'
import { SettingsGroup } from './SettingsGroup'
import { SettingsToggleRow } from './SettingsToggleRow'
import { TextInput } from './Field'
import { useT } from '../lib/i18n/react'
import { subscribeHostPlugins } from '../lib/capability/context.ts'
import { listCapabilityModules } from '../lib/capability/modules/index.ts'
import {
  CREATE_PREF_CATEGORY_ORDER,
  CREATE_PREF_DEFS,
  CUSTOM_PREF_VALUE,
  createPrefsNavPreview,
  loadCreatePrefs,
  saveCreatePref,
  subscribeCreatePrefs,
  type CreatePrefCategory,
  type CreatePrefDef,
  type CreatePrefId,
  type CreatePrefState,
} from '../lib/studio/createPrefs.ts'
import {
  loadCreatePlanAutoMakePref,
  saveCreatePlanAutoMakePref,
  subscribeCreatePlanAutoMake,
  type CreatePlanAutoMakeMode,
} from '../lib/studio/createPlanAutoMake.ts'

const AUTO_MAKE_OPTIONS: {
  mode: CreatePlanAutoMakeMode
  titleKey: string
}[] = [
  { mode: 'ask', titleKey: 'settings.createPrefs.autoMake.ask' },
  { mode: 'auto', titleKey: 'settings.createPrefs.autoMake.auto' },
  { mode: 'manual', titleKey: 'settings.createPrefs.autoMake.manual' },
]

const PREF_TITLE: Record<CreatePrefId, string> = {
  form: 'studio.createPrefs.dim.form',
  surface: 'settings.createPrefs.pref.surface',
  density: 'settings.createPrefs.pref.density',
  input: 'settings.createPrefs.pref.input',
  projection: 'settings.createPrefs.pref.projection',
  orientation: 'settings.createPrefs.pref.orientation',
  motion: 'settings.createPrefs.pref.motion',
}

const CAT_TITLE: Record<CreatePrefCategory, string> = {
  appearance: 'settings.createPrefs.cat.appearance',
  chrome: 'settings.createPrefs.cat.chrome',
  input: 'settings.createPrefs.cat.input',
  game: 'settings.createPrefs.cat.game',
}

export function CreatePrefsNavPreview() {
  const [preview, setPreview] = useState(createPrefsNavPreview)
  useEffect(() => subscribeCreatePrefs(() => setPreview(createPrefsNavPreview())), [])
  return preview
}

/**
 * Settings only lists what is remembered. The switch is "记住选择": on keeps the
 * value for future creates; off asks again. Changing a remembered value here means
 * switching it off and picking again on the next create.
 */
function rememberedHint(
  def: CreatePrefDef,
  row: CreatePrefState,
  t: (key: string) => string,
): string {
  if (row.ask) return t('settings.createPrefs.askEachTime')
  if (row.value === CUSTOM_PREF_VALUE) {
    return row.custom?.trim() || t('studio.createPrefs.opt.custom')
  }
  const opt = def.options.find((o) => o.id === row.value)
  return opt ? t(opt.labelKey) : row.value
}

export function CreatePrefsSettingsPage() {
  const t = useT()
  const [prefs, setPrefs] = useState(loadCreatePrefs)
  const [autoMakeMode, setAutoMakeMode] = useState(
    () => loadCreatePlanAutoMakePref().mode,
  )
  const [hasAsrModule, setHasAsrModule] = useState(() =>
    listCapabilityModules().some((m) => m.slot === 'asr'),
  )

  useEffect(() => subscribeCreatePrefs(() => setPrefs(loadCreatePrefs())), [])
  useEffect(
    () =>
      subscribeCreatePlanAutoMake(() =>
        setAutoMakeMode(loadCreatePlanAutoMakePref().mode),
      ),
    [],
  )
  useEffect(
    () =>
      subscribeHostPlugins(() =>
        setHasAsrModule(listCapabilityModules().some((m) => m.slot === 'asr')),
      ),
    [],
  )

  const visibleCategories = CREATE_PREF_CATEGORY_ORDER.filter(
    (cat) => hasAsrModule || cat !== 'input',
  )

  return (
    <div className="settings-stack">
      <SettingsGroup title={t('settings.createPrefs.autoMake.title')}>
        {AUTO_MAKE_OPTIONS.map((row) => (
          <SettingsChoiceRow
            key={row.mode}
            title={t(row.titleKey)}
            selected={autoMakeMode === row.mode}
            onClick={() => {
              saveCreatePlanAutoMakePref(row.mode)
              setAutoMakeMode(row.mode)
            }}
          />
        ))}
      </SettingsGroup>
      {visibleCategories.map((cat, catIndex) => {
        const defs = CREATE_PREF_DEFS.filter(
          (d) => d.category === cat && d.id !== 'surface',
        )
        const surfaceDef = CREATE_PREF_DEFS.find(
          (d) => d.category === cat && d.id === 'surface',
        )
        if (!defs.length && !surfaceDef) return null
        return (
          <div key={cat} className="settings-stack">
            {defs.length ? (
              <SettingsGroup
                title={t(CAT_TITLE[cat])}
                footer={
                  catIndex === 0 ? t('settings.createPrefs.rememberHint') : undefined
                }
              >
                {defs.map((def) => {
                  const row = prefs[def.id]
                  return (
                    <SettingsToggleRow
                      key={def.id}
                      testId={`create-pref-${def.id}`}
                      title={t(PREF_TITLE[def.id])}
                      hint={rememberedHint(def, row, t)}
                      checked={!row.ask}
                      onChange={(remember) => {
                        saveCreatePref(def.id, { ask: !remember })
                        setPrefs(loadCreatePrefs())
                      }}
                    />
                  )
                })}
              </SettingsGroup>
            ) : null}
            {surfaceDef ? (
              <SettingsGroup title={t(PREF_TITLE[surfaceDef.id])}>
                {surfaceDef.options.map((opt) => (
                  <SettingsChoiceRow
                    key={opt.id}
                    title={t(opt.labelKey)}
                    selected={prefs[surfaceDef.id].value === opt.id}
                    onClick={() => {
                      saveCreatePref(surfaceDef.id, { value: opt.id })
                      setPrefs(loadCreatePrefs())
                    }}
                  />
                ))}
                {prefs[surfaceDef.id].value === CUSTOM_PREF_VALUE ? (
                  <TextInput
                    value={prefs[surfaceDef.id].custom ?? ''}
                    onChange={(e) => {
                      saveCreatePref(surfaceDef.id, {
                        value: CUSTOM_PREF_VALUE,
                        custom: e.target.value,
                      })
                      setPrefs(loadCreatePrefs())
                    }}
                    placeholder={t('studio.createPrefs.customPlaceholder')}
                    aria-label={t(PREF_TITLE[surfaceDef.id])}
                  />
                ) : null}
              </SettingsGroup>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}
