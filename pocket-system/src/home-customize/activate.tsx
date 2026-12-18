/**
 * Home customization package: registers its pages, commands, stages, bodies and
 * foots on the companion seats, the way the light-app package does for create.
 * The host sheet (`CompanionFaceSheet`) shows whichever stage is active.
 */
import { isHostSpaceActive } from '../lib/capability/context.ts'
import { HOST_SPACES } from '../lib/capability/hostPlugins.ts'
import { LOCALE_CHANGE_EVENT, t } from '../lib/i18n/runtime.ts'
import {
  HOME_CUSTOMIZE_COMMAND,
  HOME_CUSTOMIZE_COMMAND_IDS,
  HOME_CUSTOMIZE_OWNER,
  HOME_CUSTOMIZE_PAGE,
  homeCustomizeFaceOfStage,
  isHomeCustomizeStage,
} from '../lib/homeCustomize/ids.ts'
import {
  closeHomeCustomize,
  getHomeCustomizeHost,
  getHomeCustomizeState,
  setHomeCustomizeFace,
  subscribeHomeCustomize,
} from '../lib/homeCustomize/session.ts'
import {
  agentCompanionApi,
  companionPageApi,
  quickCommandsApi,
} from '../lib/studio/agentCompanion.ts'
import { registerCompanionPageBody } from '../lib/studio/companionPageBodies.ts'
import { registerCompanionPageFoot } from '../lib/studio/companionPageFoots.ts'
import {
  registerCommandChrome,
  touchCommandChrome,
} from '../lib/studio/commandChrome.tsx'
import { ChatPageIcon, PlanPageIcon } from '../light-app/icons.tsx'
import {
  HomeCustomizeChatFace,
  HomeCustomizeChatFoot,
  HomeCustomizePlanFace,
  HomeCustomizePlanFoot,
} from './pages.tsx'

function hasPlan(): boolean {
  return (getHomeCustomizeState().plan?.mutations.length ?? 0) > 0
}

function registerLabels(): void {
  companionPageApi.register({
    id: HOME_CUSTOMIZE_PAGE.chat,
    title: t('library.chats.voice'),
    presentation: 'inline',
  })
  companionPageApi.register({
    id: HOME_CUSTOMIZE_PAGE.plan,
    title: t('studio.createIm.plan'),
    presentation: 'inline',
  })
  quickCommandsApi.register({
    id: HOME_CUSTOMIZE_COMMAND.chat,
    label: t('library.chats.voice'),
    testId: 'home-customize-open-chat',
    opensStage: HOME_CUSTOMIZE_PAGE.chat,
    placement: 'foot',
  })
  quickCommandsApi.register({
    id: HOME_CUSTOMIZE_COMMAND.plan,
    label: t('studio.createIm.plan'),
    testId: 'home-customize-open-plan',
    opensStage: HOME_CUSTOMIZE_PAGE.plan,
    placement: 'foot',
  })
}

/**
 * Bring the companion seats in line with the session: the stage that shows the
 * session's face (the plan face only while there is a plan), and whether the
 * face keys are offered at all.
 */
function sync(): void {
  const s = getHomeCustomizeState()
  if (!s.open) return
  const plan = hasPlan()
  const want =
    plan && s.face === 'plan' ? HOME_CUSTOMIZE_PAGE.plan : HOME_CUSTOMIZE_PAGE.chat
  const active = agentCompanionApi.getActiveStageId()
  if ((active == null || isHomeCustomizeStage(active)) && active !== want) {
    agentCompanionApi.enter(want)
  }
  if (plan && getHomeCustomizeHost()?.hasKey) {
    quickCommandsApi.contribute(HOME_CUSTOMIZE_OWNER, [
      ...HOME_CUSTOMIZE_COMMAND_IDS,
    ])
  } else {
    quickCommandsApi.withdraw(HOME_CUSTOMIZE_OWNER)
  }
  touchCommandChrome()
}

/**
 * The seat changed hands. A face key moves the session's face; another
 * package taking the seat (a create session) steps this sheet down.
 */
function onStage(): void {
  if (!getHomeCustomizeState().open) return
  const active = agentCompanionApi.getActiveStageId()
  const face = homeCustomizeFaceOfStage(active)
  if (face) setHomeCustomizeFace(face)
  else if (active != null) closeHomeCustomize()
  else sync()
}

export function activateHomeCustomize(): () => void {
  if (!isHostSpaceActive(HOST_SPACES.uiAgentCompanion)) {
    throw new Error('首页定制需要阶段组合插件')
  }
  registerLabels()
  for (const id of [HOME_CUSTOMIZE_PAGE.chat, HOME_CUSTOMIZE_PAGE.plan]) {
    agentCompanionApi.registerStage({
      id,
      pageId: id,
      commandIds: [...HOME_CUSTOMIZE_COMMAND_IDS],
      ownerId: HOME_CUSTOMIZE_OWNER,
      face: 'peer',
    })
  }
  const undo = [
    registerCommandChrome(HOME_CUSTOMIZE_COMMAND.chat, {
      icon: <ChatPageIcon />,
    }),
    registerCommandChrome(HOME_CUSTOMIZE_COMMAND.plan, {
      icon: <PlanPageIcon />,
      enabled: hasPlan,
    }),
    registerCompanionPageBody(HOME_CUSTOMIZE_PAGE.chat, () => (
      <HomeCustomizeChatFace />
    )),
    registerCompanionPageBody(HOME_CUSTOMIZE_PAGE.plan, () => (
      <HomeCustomizePlanFace />
    )),
    registerCompanionPageFoot(HOME_CUSTOMIZE_PAGE.chat, () => (
      <HomeCustomizeChatFoot />
    )),
    registerCompanionPageFoot(HOME_CUSTOMIZE_PAGE.plan, () => (
      <HomeCustomizePlanFoot />
    )),
    agentCompanionApi.subscribe(onStage),
    subscribeHomeCustomize(sync),
  ]
  const onLocale = () => registerLabels()
  if (typeof window !== 'undefined') {
    window.addEventListener(LOCALE_CHANGE_EVENT, onLocale)
  }
  sync()
  return () => {
    if (typeof window !== 'undefined') {
      window.removeEventListener(LOCALE_CHANGE_EVENT, onLocale)
    }
    for (const fn of undo) fn()
    quickCommandsApi.withdraw(HOME_CUSTOMIZE_OWNER)
    if (isHomeCustomizeStage(agentCompanionApi.getActiveStageId())) {
      agentCompanionApi.leave()
    }
    for (const id of [HOME_CUSTOMIZE_PAGE.chat, HOME_CUSTOMIZE_PAGE.plan]) {
      agentCompanionApi.unregisterStage(id)
      companionPageApi.unregister(id)
    }
    for (const id of HOME_CUSTOMIZE_COMMAND_IDS) quickCommandsApi.unregister(id)
  }
}
