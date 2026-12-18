import { useEffect, useState } from 'react'
import {
  isShellDebugHudEnabled,
  setShellDebugHudEnabled,
  subscribeShellDebug,
} from '../lib/diagnostics/shellDebug'
import { useT } from '../lib/i18n/react'
import {
  isLiveChatModelDisplayEnabled,
  setLiveChatModelDisplayEnabled,
  subscribeLiveChatModelDisplay,
} from '../lib/llm/liveChatModelDisplay'
import {
  isSessionUsageDisplayEnabled,
  setSessionUsageDisplayEnabled,
  subscribeSessionUsageDisplay,
} from '../lib/llm/sessionUsageDisplay'
import {
  isLlmTraceEnabled,
  setLlmTraceEnabled,
  subscribeLlmTrace,
} from '../lib/llm/agentEventLog'
import {
  isTechnicalChatEnabled,
  setTechnicalChatEnabled,
  subscribeTechnicalChat,
} from '../lib/llm/technicalChatDisplay'
import {
  developerModeOn,
  setDeveloperMode,
  subscribeDeveloperMode,
} from '../lib/settings/developerMode.ts'
import { writeClipboardText } from '../lib/clipboardHost'
import { canUseAppLogHost, dumpAppLog } from '../lib/diagnostics/appLogHost'
import { resetHostSettings } from '../lib/resetHostSettings'
import {
  loadAdvancedInspect,
  saveAdvancedInspect,
  subscribeAdvancedInspect,
} from '../lib/library/advancedInspect.ts'
import {
  type AbsorbFlagName,
  readAbsorbFlags,
  setAbsorbFlag,
  subscribeAbsorbFlags,
} from '../lib/agent/kernel/absorbFlags.ts'
import {
  loadThinkingEnabled,
  saveThinkingEnabled,
} from '../lib/agent/effortTier.ts'
import { loadLiveOutput, saveLiveOutput } from '../lib/agent/liveOutput.ts'
import {
  loadAllowHeavyProjects,
  saveAllowHeavyProjects,
} from '../lib/studio/heavyProjects.ts'
import { subscribeStudioDevPrefs } from '../lib/studio/devPrefs.ts'
import { Button } from './Button'
import { Modal } from './Modal'
import { SettingsActionRow } from './SettingsActionRow'
import { SettingsGroup } from './SettingsGroup'
import { SettingsToggleRow } from './SettingsToggleRow'
import {
  ACCESS_TEST_MAX_AGE_SEC,
  isAccessTestMaxAgeEnabled,
  setAccessTestMaxAgeSec,
} from '../lib/cloud/prefs.ts'

const ABSORB_DEV_KEYS: AbsorbFlagName[] = [
  'parallel',
  'jobs',
  'barge',
  'explore',
]

interface Props {
  onMessage?: (msg: string) => void
}

/**
 * Local-only developer / troubleshooting toggles (Settings → Developer options → Developer).
 * Add future debug switches here rather than on the settings root.
 */
export function DeveloperSettingsPanel({ onMessage }: Props) {
  const t = useT()
  const [sessionUsageDisplay, setSessionUsageDisplay] = useState(() =>
    isSessionUsageDisplayEnabled(),
  )
  const [liveChatModelDisplay, setLiveChatModelDisplay] = useState(() =>
    isLiveChatModelDisplayEnabled(),
  )
  const [shellDebugHud, setShellDebugHud] = useState(() =>
    isShellDebugHudEnabled(),
  )
  const [technicalChat, setTechnicalChat] = useState(() =>
    isTechnicalChatEnabled(),
  )
  const [llmTrace, setLlmTrace] = useState(() => isLlmTraceEnabled())
  const [advancedInspect, setAdvancedInspect] = useState(() =>
    loadAdvancedInspect(),
  )
  const [accessTestMaxAge, setAccessTestMaxAge] = useState(() =>
    isAccessTestMaxAgeEnabled(),
  )
  const [devMode, setDevMode] = useState(() => developerModeOn())
  useEffect(() => {
    setDevMode(developerModeOn())
    return subscribeDeveloperMode(() => setDevMode(developerModeOn()))
  }, [])
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false)
  const [appLogOpen, setAppLogOpen] = useState(false)
  const [appLogBusy, setAppLogBusy] = useState(false)
  const [appLogText, setAppLogText] = useState('')
  const [appLogNote, setAppLogNote] = useState('')
  const [absorb, setAbsorb] = useState(() => readAbsorbFlags())
  const [thinkingEnabled, setThinkingEnabled] = useState(() =>
    loadThinkingEnabled(),
  )
  const [liveOutputEnabled, setLiveOutputEnabled] = useState(() =>
    loadLiveOutput(),
  )
  const [allowHeavy, setAllowHeavy] = useState(() => loadAllowHeavyProjects())
  const [heavyConfirmOpen, setHeavyConfirmOpen] = useState(false)

  useEffect(() => {
    setSessionUsageDisplay(isSessionUsageDisplayEnabled())
    return subscribeSessionUsageDisplay(() => {
      setSessionUsageDisplay(isSessionUsageDisplayEnabled())
    })
  }, [])

  useEffect(() => {
    setLiveChatModelDisplay(isLiveChatModelDisplayEnabled())
    return subscribeLiveChatModelDisplay(() => {
      setLiveChatModelDisplay(isLiveChatModelDisplayEnabled())
    })
  }, [])

  useEffect(() => {
    setShellDebugHud(isShellDebugHudEnabled())
    return subscribeShellDebug(() => {
      setShellDebugHud(isShellDebugHudEnabled())
    })
  }, [])

  useEffect(() => {
    setTechnicalChat(isTechnicalChatEnabled())
    return subscribeTechnicalChat(() => {
      setTechnicalChat(isTechnicalChatEnabled())
    })
  }, [])

  useEffect(() => {
    setLlmTrace(isLlmTraceEnabled())
    return subscribeLlmTrace(() => {
      setLlmTrace(isLlmTraceEnabled())
    })
  }, [])

  useEffect(() => {
    setAdvancedInspect(loadAdvancedInspect())
    return subscribeAdvancedInspect(() => {
      setAdvancedInspect(loadAdvancedInspect())
    })
  }, [])

  useEffect(() => {
    const sync = () => {
      setAbsorb(readAbsorbFlags())
      setThinkingEnabled(loadThinkingEnabled())
      setLiveOutputEnabled(loadLiveOutput())
      setAllowHeavy(loadAllowHeavyProjects())
    }
    sync()
    const unsubAbsorb = subscribeAbsorbFlags(sync)
    const unsubDev = subscribeStudioDevPrefs(sync)
    return () => {
      unsubAbsorb()
      unsubDev()
    }
  }, [])

  return (
    <div className="settings-stack">
      <SettingsGroup>
        <SettingsToggleRow
          title={t('settings.devMode.toggle')}
          hint={t('settings.devMode.hint')}
          checked={devMode}
          onChange={(on) => setDeveloperMode(on)}
          testId="settings-developer-mode-toggle"
        />
      </SettingsGroup>
      <SettingsGroup
        title={t('settings.devCreate.title')}
      >
        {ABSORB_DEV_KEYS.map((id) => (
          <SettingsToggleRow
            key={id}
            title={t(`settings.absorb.${id}.toggle`)}
            hint={t(`settings.absorb.${id}.hint`)}
            checked={absorb[id]}
            onChange={(on) => {
              setAbsorbFlag(id, on)
              setAbsorb(readAbsorbFlags())
              onMessage?.(
                on
                  ? t(`settings.absorb.${id}.enabled`)
                  : t(`settings.absorb.${id}.disabled`),
              )
            }}
          />
        ))}
        <SettingsToggleRow
          title={t('studio.composer.thinking')}
          hint={t('settings.devCreate.thinking.hint')}
          checked={thinkingEnabled}
          onChange={(on) => {
            saveThinkingEnabled(on)
            setThinkingEnabled(loadThinkingEnabled())
            onMessage?.(
              on
                ? t('settings.devCreate.thinking.enabled')
                : t('settings.devCreate.thinking.disabled'),
            )
          }}
        />
        <SettingsToggleRow
          title={t('studio.composer.liveOutput')}
          hint={t('settings.devCreate.liveOutput.hint')}
          checked={liveOutputEnabled}
          onChange={(on) => {
            saveLiveOutput(on)
            setLiveOutputEnabled(loadLiveOutput())
            onMessage?.(
              on
                ? t('settings.devCreate.liveOutput.enabled')
                : t('settings.devCreate.liveOutput.disabled'),
            )
          }}
        />
        <SettingsToggleRow
          title={t('studio.heavy.label')}
          hint={t('settings.devCreate.heavy.hint')}
          checked={allowHeavy}
          onChange={(on) => {
            if (on) {
              setHeavyConfirmOpen(true)
              return
            }
            if (!saveAllowHeavyProjects(false)) {
              onMessage?.(t('studio.heavy.saveFailed'))
              return
            }
            setAllowHeavy(false)
            onMessage?.(t('settings.devCreate.heavy.disabled'))
          }}
        />
      </SettingsGroup>
      <SettingsGroup title={t('settings.developerHub.group.debug')}>
        <SettingsToggleRow
          title={t('settings.advancedInspect.toggle')}
          hint={t('settings.advancedInspect.hint')}
          checked={advancedInspect}
          onChange={(on) => {
            if (!saveAdvancedInspect(on)) {
              onMessage?.(t('settings.advancedInspect.saveFailed'))
              return
            }
            setAdvancedInspect(on)
            onMessage?.(
              on
                ? t('settings.advancedInspect.enabled')
                : t('settings.advancedInspect.disabled'),
            )
          }}
        />
        <SettingsToggleRow
          title={t('settings.technicalChat.toggle')}
          hint={t('settings.technicalChat.hint')}
          checked={technicalChat}
          onChange={(on) => {
            setTechnicalChatEnabled(on)
            setTechnicalChat(on)
            onMessage?.(
              on
                ? t('settings.technicalChat.enabled')
                : t('settings.technicalChat.disabled'),
            )
          }}
        />
        <SettingsToggleRow
          title={t('settings.llmTrace.toggle')}
          hint={t('settings.llmTrace.hint')}
          checked={llmTrace}
          onChange={(on) => {
            setLlmTraceEnabled(on)
            setLlmTrace(on)
            onMessage?.(
              on ? t('settings.llmTrace.enabled') : t('settings.llmTrace.disabled'),
            )
          }}
        />
        <SettingsToggleRow
          title={t('settings.sessionUsage.toggle')}
          hint={t('settings.sessionUsage.hint')}
          checked={sessionUsageDisplay}
          onChange={(on) => {
            setSessionUsageDisplayEnabled(on)
            setSessionUsageDisplay(on)
            onMessage?.(
              on
                ? t('settings.sessionUsage.enabled')
                : t('settings.sessionUsage.disabled'),
            )
          }}
        />
        <SettingsToggleRow
          title={t('settings.liveChatModel.toggle')}
          hint={t('settings.liveChatModel.hint')}
          checked={liveChatModelDisplay}
          onChange={(on) => {
            setLiveChatModelDisplayEnabled(on)
            setLiveChatModelDisplay(on)
            onMessage?.(
              on
                ? t('settings.liveChatModel.enabled')
                : t('settings.liveChatModel.disabled'),
            )
          }}
        />
        <SettingsToggleRow
          title={t('settings.accessTestMaxAge.toggle')}
          hint={t('settings.accessTestMaxAge.hint')}
          checked={accessTestMaxAge}
          onChange={(on) => {
            setAccessTestMaxAgeSec(on ? ACCESS_TEST_MAX_AGE_SEC : 0)
            setAccessTestMaxAge(on)
            onMessage?.(
              on
                ? t('settings.accessTestMaxAge.enabled')
                : t('settings.accessTestMaxAge.disabled'),
            )
          }}
        />
        <SettingsToggleRow
          title={t('settings.shellDebug.toggle')}
          hint={t('settings.shellDebug.hint')}
          checked={shellDebugHud}
          onChange={(on) => {
            setShellDebugHudEnabled(on)
            setShellDebugHud(on)
            onMessage?.(
              on
                ? t('settings.shellDebug.enabled')
                : t('settings.shellDebug.disabled'),
            )
          }}
        />
      </SettingsGroup>
      <SettingsGroup title={t('settings.appLog.title')}>
        <SettingsActionRow
          title={t('settings.appLog.open')}
          busy={appLogBusy}
          onClick={() => {
            if (!canUseAppLogHost()) {
              onMessage?.(t('settings.appLog.webOnly'))
              return
            }
            setAppLogBusy(true)
            try {
              const dump = dumpAppLog()
              if (!dump.available) {
                onMessage?.(t('settings.appLog.unavailable'))
                return
              }
              setAppLogText(dump.text)
              setAppLogNote(
                dump.text.trim()
                  ? dump.truncated
                    ? t('settings.appLog.truncated')
                    : ''
                  : t('settings.appLog.empty'),
              )
              setAppLogOpen(true)
            } catch {
              onMessage?.(t('settings.appLog.failed'))
            } finally {
              setAppLogBusy(false)
            }
          }}
        />
      </SettingsGroup>
      <SettingsGroup footer={t('settings.resetAll.hint')}>
        <SettingsActionRow
          title={t('settings.resetAll.action')}
          danger
          onClick={() => setResetConfirmOpen(true)}
        />
      </SettingsGroup>
      {heavyConfirmOpen ? (
        <Modal
          title={t('studio.heavy.confirmTitle')}
          confirmLabel={t('studio.heavy.confirmEnable')}
          cancelLabel={t('studio.heavy.confirmCancel')}
          onConfirm={() => {
            setHeavyConfirmOpen(false)
            if (!saveAllowHeavyProjects(true)) {
              onMessage?.(t('studio.heavy.saveFailed'))
              return
            }
            setAllowHeavy(true)
            onMessage?.(t('settings.devCreate.heavy.enabled'))
          }}
          onCancel={() => setHeavyConfirmOpen(false)}
        >
          <p>{t('studio.heavy.confirmBody')}</p>
        </Modal>
      ) : null}
      {resetConfirmOpen ? (
        <Modal
          title={t('settings.resetAll.confirmTitle')}
          confirmLabel={t('settings.resetAll.confirmAction')}
          danger
          onConfirm={() => {
            try {
              resetHostSettings()
            } catch {
              setResetConfirmOpen(false)
              onMessage?.(t('settings.resetAll.failed'))
            }
          }}
          onCancel={() => setResetConfirmOpen(false)}
        >
          <p>{t('settings.resetAll.confirm')}</p>
        </Modal>
      ) : null}
      {appLogOpen ? (
        <Modal
          className="app-log-modal"
          title={t('settings.appLog.title')}
          confirmLabel={t('settings.appLog.close')}
          showCancel={false}
          actions={
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                void writeClipboardText(appLogText)
                  .then(() => onMessage?.(t('settings.appLog.copied')))
                  .catch(() => onMessage?.(t('settings.appLog.failed')))
              }}
            >
              {t('settings.appLog.copy')}
            </Button>
          }
          onConfirm={() => setAppLogOpen(false)}
          onCancel={() => setAppLogOpen(false)}
        >
          {appLogNote ? <p className="settings-section-preview">{appLogNote}</p> : null}
          <pre className="app-log-dump">{appLogText}</pre>
        </Modal>
      ) : null}
    </div>
  )
}
