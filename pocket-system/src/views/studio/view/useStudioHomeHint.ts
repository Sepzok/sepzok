import { offersOfficialLogin, aiGuidance } from '../../../lib/firstRun/aiGuidance.ts'
import {
  useState,
  useEffect,
  useCallback,
} from 'react'
import { requestAddToHomeScreen } from '../../../lib/a2hs'
import { capabilityOn } from '../../../lib/capability/query.ts'
import { rememberLoginReturn } from '../../../lib/firstRun/loginReturn.ts'
import { shouldOfferPackLightAppApk } from '../../../lib/player/eligibility.ts'
import {
  requestPinAppShortcut,
  isAppShortcutPinned,
} from '../../../lib/shortcuts'
import { createPlanHasOpenChecklist } from '../../../lib/studio/createPlan.ts'
import { dismissFirstSuccessModifyTip } from '../../../lib/studio/firstSuccessModifyTip'
import {
  acceptFirstSuccessPinTip,
  shouldDismissFeedbackAskAfterHomeInstall,
  dismissFirstSuccessPinTip,
  readyAskHomeActionFlags,
} from '../../../lib/studio/firstSuccessPinTip'
import { detectHomeScreenOffer } from '../../../lib/studio/homeScreenOffer'
import {
  latestOpenPromptFor,
  PROMPT_ACTION_GOT_IT,
  PROMPT_ACTION_LOGIN,
  PROMPT_ACTION_PIN_LATER,
  PROMPT_ACTION_PACK_APK,
  PROMPT_ACTION_PIN_ADD,
  PROMPT_ACTION_OPEN_IDEA,
} from '../../../lib/studio/transcriptPrompts'
import { isCompletedIdeaCard } from '../../../lib/studio/createImIdeaCards.ts'
import type { ChatMessage } from '../../../types'

export type OpenIdeaFromTranscriptDeps = {
  openIdeaScope: (opts?: {
    preserve?: boolean
    selectedMsgId?: string | null
  }) => void
  paintIdeaSpot?: (text: string) => void
  persistMessageAction: (messageId: string, actionId: string) => Promise<void>
}

/** Conversation「打开创意」— scope open + select this card (+ spot when completed). */
export async function runOpenIdeaFromTranscriptAction(
  message: ChatMessage,
  actionId: string,
  deps: OpenIdeaFromTranscriptDeps,
): Promise<void> {
  deps.openIdeaScope({ preserve: true, selectedMsgId: message.id })
  if (isCompletedIdeaCard(message)) {
    deps.paintIdeaSpot?.(message.content)
  }
  await deps.persistMessageAction(message.id, actionId)
}

export function useStudioHomeHint(studioBag: Record<string, any>) {
  const {
    app,
    appRef,
    dismissPendingAskRef,
    onGoSettings,
    persistLauncherReveal,
    persistMessageAction,
    setPackTarget,
  } = studioBag
  const [pinHomeHint, setPinHomeHint] = useState('')
  const [pinHomeBusy, setPinHomeBusy] = useState(false)
  const [homeOfferEpoch, setHomeOfferEpoch] = useState(0)
  useEffect(() => {
    setPinHomeHint('')
    setPinHomeBusy(false)
  }, [app.id])
  const onAddToHomeScreen = useCallback(async () => {
    if (pinHomeBusy) return false
    setPinHomeBusy(true)
    try {
      const kind = detectHomeScreenOffer()
      const result =
        kind === 'pin-app'
          ? await requestPinAppShortcut({
              id: app.id,
              name: app.name,
              icon: app.icon,
            })
          : await requestAddToHomeScreen()
      setPinHomeHint(result.message)
      if (result.ok) {
        acceptFirstSuccessPinTip(app.id)
        await persistLauncherReveal()
        return true
      }
      return false
    } finally {
      setPinHomeBusy(false)
    }
  }, [app.icon, app.id, app.name, persistLauncherReveal, pinHomeBusy])
  const completeFeatureDoneHomeOffer = useCallback(
    async (actionId: typeof PROMPT_ACTION_PIN_ADD | typeof PROMPT_ACTION_PACK_APK) => {
      acceptFirstSuccessPinTip(appRef.current.id)
      await persistLauncherReveal()
      const pin = latestOpenPromptFor(appRef.current.messages, 'pin')
      if (pin) await persistMessageAction(pin.id, actionId)
      const purpose =
        appRef.current.pendingAsk?.purpose || appRef.current.liveAsk?.purpose
      if (shouldDismissFeedbackAskAfterHomeInstall(purpose)) {
        await dismissPendingAskRef.current()
      }
    },
    [persistLauncherReveal, persistMessageAction],
  )

  const handlePromptAction = useCallback(
    async (message: ChatMessage, actionId: string) => {
      if (message.actionTaken) return
      if (message.kind === 'idea' && actionId === PROMPT_ACTION_OPEN_IDEA) {
        const openIdeaScope = studioBag.openIdeaScope as
          | OpenIdeaFromTranscriptDeps['openIdeaScope']
          | undefined
        if (typeof openIdeaScope !== 'function') {
          throw new Error('openIdeaScope missing on studio bag')
        }
        await runOpenIdeaFromTranscriptAction(message, actionId, {
          openIdeaScope,
          paintIdeaSpot: studioBag.paintIdeaSpot as
            | OpenIdeaFromTranscriptDeps['paintIdeaSpot']
            | undefined,
          persistMessageAction,
        })
        return
      }
      if (message.kind !== 'prompt') return
      if (
        message.promptPurpose === 'tip' &&
        actionId === PROMPT_ACTION_GOT_IT
      ) {
        dismissFirstSuccessModifyTip()
        await persistMessageAction(message.id, actionId)
        return
      }
      if (
        message.promptPurpose === 'setup' &&
        actionId === PROMPT_ACTION_LOGIN
      ) {
        await persistMessageAction(message.id, actionId)
        if (!offersOfficialLogin()) {
          onGoSettings(aiGuidance().page)
          return
        }
        rememberLoginReturn({
          view: 'studio',
          appId: app.id,
          presentation: 'workbench',
        })
        onGoSettings('online-account')
        return
      }
      if (
        message.promptPurpose === 'pin' &&
        actionId === PROMPT_ACTION_PIN_LATER
      ) {
        dismissFirstSuccessPinTip(app.id)
        await persistMessageAction(message.id, actionId)
        return
      }
      if (
        message.promptPurpose === 'pin' &&
        actionId === PROMPT_ACTION_PACK_APK
      ) {
        setPackTarget(app)
        return
      }
      if (
        message.promptPurpose === 'pin' &&
        actionId === PROMPT_ACTION_PIN_ADD
      ) {
        const ok = await onAddToHomeScreen()
        if (ok) await completeFeatureDoneHomeOffer(PROMPT_ACTION_PIN_ADD)
      }
    },
    [
      app,
      completeFeatureDoneHomeOffer,
      onAddToHomeScreen,
      onGoSettings,
      persistMessageAction,
      studioBag,
    ],
  )
  return {
    pinHomeHint,
    setPinHomeHint,
    pinHomeBusy,
    setPinHomeBusy,
    homeOfferEpoch,
    setHomeOfferEpoch,
    onAddToHomeScreen,
    completeFeatureDoneHomeOffer,
    handlePromptAction,
  }
}

export function useStudioHomeOffer(studioBag: Record<string, any>) {
  const {
    app,
    busy,
    completeFeatureDoneHomeOffer,
    createPrefsAsk,
    hasWorkingCreatePreview,
    homeOfferEpoch,
    hudAsk,
    onAddToHomeScreen,
    persistMessageAction,
    pinHomeBusy,
    setHomeOfferEpoch,
    setPackTarget,
    tr,
  } = studioBag
  void homeOfferEpoch
  const readyHomeFlags = createPrefsAsk
    ? null
    : readyAskHomeActionFlags({
        purpose: hudAsk?.purpose,
        hasWorkingPreview: hasWorkingCreatePreview,
        layoutAsk: hudAsk?.layoutAsk,
        runIdle: !busy,
        pendingContinue: Boolean(app.pendingContinue),
        planChecklistOpen: createPlanHasOpenChecklist(app.createPlan),
        appId: app.id,
        offerKind: detectHomeScreenOffer(),
        canPack: shouldOfferPackLightAppApk(app) && capabilityOn('packApk'),
        alreadyPinned: isAppShortcutPinned(app.id),
      })
  const homeActions = readyHomeFlags
    ? {
        addLabel: readyHomeFlags.add
          ? tr('studio.tip.firstSuccessPin.add')
          : undefined,
          packLabel: readyHomeFlags.pack
          ? tr('studio.tip.firstSuccessPin.pack')
          : undefined,
        laterLabel: tr('studio.tip.firstSuccessPin.later'),
        pinBusy: pinHomeBusy,
        onAdd: () => {
          void (async () => {
            const ok = await onAddToHomeScreen()
            if (ok) await completeFeatureDoneHomeOffer(PROMPT_ACTION_PIN_ADD)
          })()
        },
        onPack: () => setPackTarget(app),
        onLater: () => {
          dismissFirstSuccessPinTip(app.id)
          setHomeOfferEpoch((n) => n + 1)
          const pin = latestOpenPromptFor(app.messages, 'pin')
          if (pin) void persistMessageAction(pin.id, PROMPT_ACTION_PIN_LATER)
        },
      }
    : undefined
  return { readyHomeFlags, homeActions }
}
