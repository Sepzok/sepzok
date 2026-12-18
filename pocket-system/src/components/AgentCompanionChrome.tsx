import { useSyncExternalStore, type ComponentProps, type ReactNode } from 'react'
import { useCompanionBootPending } from '../lib/studio/companionBoot.ts'
// The command strip's key styles live with the foot-key rules.
import '../light-app/light-app.css'
import { Button } from './Button'
import {
  agentCompanionApi,
  companionPageApi,
  quickCommandsApi,
  type QuickCommandDef,
} from '../lib/studio/agentCompanion.ts'
import {
  getCompanionPageBody,
  getCompanionPageBodiesRevision,
  subscribeCompanionPageBodies,
} from '../lib/studio/companionPageBodies.ts'
import {
  getCompanionPageHead,
  getCompanionPageHeadsRevision,
  subscribeCompanionPageHeads,
} from '../lib/studio/companionPageHeads.ts'
import {
  getCommandChrome,
  getCommandChromeRevision,
  subscribeCommandChrome,
} from '../lib/studio/commandChrome.tsx'
import { isHostUiDesktop } from '../lib/hostUiKind.ts'
import { useT } from '../lib/i18n/react'
import { setCreatePageOpenSource } from '../lib/studio/createPageOpenSource.ts'
import { LIGHT_APP_PAGE } from '../lib/studio/lightAppPages.ts'

function useCompanionPage() {
  return useSyncExternalStore(
    companionPageApi.subscribe,
    () => companionPageApi.getOpen(),
    () => null,
  )
}

function useVisibleCommands() {
  return useSyncExternalStore(
    quickCommandsApi.subscribe,
    () => quickCommandsApi.listVisible(),
    () => [],
  )
}

function useActiveStage() {
  return useSyncExternalStore(
    agentCompanionApi.subscribe,
    () => agentCompanionApi.getActiveStageId(),
    () => null,
  )
}

function usePageBodiesRevision() {
  return useSyncExternalStore(
    subscribeCompanionPageBodies,
    getCompanionPageBodiesRevision,
    () => 0,
  )
}

function usePageHeadsRevision() {
  return useSyncExternalStore(
    subscribeCompanionPageHeads,
    getCompanionPageHeadsRevision,
    () => 0,
  )
}

function useCommandChromeRevision() {
  return useSyncExternalStore(
    subscribeCommandChrome,
    getCommandChromeRevision,
    () => 0,
  )
}

/**
 * `tabs` / `steps` are the two levels of one switcher: places, then the
 * sections inside a place. `head` holds standalone actions beside the places.
 * Each shows only commands of its own tier.
 */
type StripPlacement =
  | 'bubble'
  | 'foot'
  | 'toolbar'
  | 'tabs'
  | 'steps'
  | 'head'

function stripTier(
  placement: StripPlacement,
): 'tab' | 'step' | 'head-action' | null {
  if (placement === 'tabs') return 'tab'
  if (placement === 'steps') return 'step'
  if (placement === 'head') return 'head-action'
  return null
}

/** Glass role of each tiered strip (docs/design/GLASS_STYLE.md). */
function stripGlassClass(placement: StripPlacement): string | null {
  if (placement === 'tabs') return 'glass-seg'
  if (placement === 'steps') return 'glass-steps'
  return null
}

function stripTestId(placement: StripPlacement): string {
  if (placement === 'tabs') return 'create-page-tabs'
  if (placement === 'steps') return 'create-page-steps'
  if (placement === 'head') return 'create-head-actions'
  if (placement === 'toolbar') return 'sepzok-companion-commands'
  return 'create-bubble-page-actions'
}

function CommandStrip({
  commands,
  placement,
  disabledIds,
  pressedIds,
  onRunCommand,
  onUiCommand,
}: {
  commands: QuickCommandDef[]
  placement: StripPlacement
  disabledIds?: ReadonlySet<string>
  pressedIds?: ReadonlySet<string>
  onRunCommand?: (prompt: string) => void
  onUiCommand?: (cmd: QuickCommandDef) => void
}) {
  const t = useT()
  useCommandChromeRevision()
  const stageId = useActiveStage()
  if (commands.length === 0) return null
  const tier = stripTier(placement)
  const glass = stripGlassClass(placement)
  return (
    <div
      className={
        tier
          ? ['sepzok-companion-commands', `is-${placement}`, glass]
              .filter(Boolean)
              .join(' ')
          : `sepzok-companion-commands is-${placement} studio-im-bubble-page-actions is-${placement === 'toolbar' ? 'bubble' : placement}`
      }
      data-testid={stripTestId(placement)}
      data-placement={placement === 'toolbar' ? 'bubble' : placement}
      data-from-quick-commands="1"
      role={placement === 'tabs' ? 'tablist' : 'toolbar'}
      aria-label={t('chrome.companion.commandsAria')}
    >
      {commands.map((cmd, index) => {
        const chrome = getCommandChrome(cmd.id)
        const enabled = chrome?.enabled ? chrome.enabled() : true
        const disabled = !enabled || (disabledIds?.has(cmd.id) ?? false)
        const pressed =
          pressedIds?.has(cmd.id) ||
          (chrome?.pressed ? chrome.pressed() : false) ||
          (cmd.opensStage != null && cmd.opensStage === stageId)
        const icon = chrome?.icon
        const progress = chrome?.progress ? chrome.progress() : undefined
        return (
          <button
            key={cmd.id}
            data-progress={progress}
            aria-current={
              placement === 'steps' && pressed ? 'step' : undefined
            }
            type="button"
            className={[
              'sepzok-companion-key',
              placement === 'head' ? 'glass-ghost' : null,
              placement === 'steps' && pressed ? 'is-on' : null,
              cmd.testId
                ? cmd.testId.replace(/^create-open-/, 'studio-create-open-')
                : null,
            ]
              .filter(Boolean)
              .join(' ')}
            data-testid={cmd.testId ?? undefined}
            data-command-id={cmd.id}
            data-showcase-anchor={
              cmd.opensStage === LIGHT_APP_PAGE.plan
                ? 'plan'
                : cmd.opensStage === LIGHT_APP_PAGE.preview
                  ? 'preview'
                  : undefined
            }
            data-showcase-tier={
              cmd.opensStage === LIGHT_APP_PAGE.plan ||
              cmd.opensStage === LIGHT_APP_PAGE.preview
                ? 'chrome'
                : undefined
            }
            aria-label={cmd.label}
            role={placement === 'tabs' ? 'tab' : undefined}
            aria-selected={placement === 'tabs' ? pressed : undefined}
            aria-pressed={placement === 'tabs' ? undefined : pressed}
            disabled={disabled}
            onClick={() => {
              if (chrome?.onActivate) {
                chrome.onActivate()
                onUiCommand?.(cmd)
                if (cmd.prompt) onRunCommand?.(cmd.prompt)
                return
              }
              if (cmd.opensStage) {
                const openStage = cmd.opensStage
                if (
                  openStage === LIGHT_APP_PAGE.plan ||
                  openStage === LIGHT_APP_PAGE.preview
                ) {
                  setCreatePageOpenSource('manual')
                }
                agentCompanionApi.enter(openStage)
              }
              onUiCommand?.(cmd)
              if (cmd.prompt) onRunCommand?.(cmd.prompt)
            }}
          >
            {placement === 'steps' ? (
              <i className="glass-steps__num" aria-hidden="true">
                {index + 1}
              </i>
            ) : (
              icon
            )}
            <span
              className={
                placement === 'steps'
                  ? 'studio-create-open-label glass-steps__label'
                  : 'studio-create-open-label'
              }
            >
              {cmd.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/**
 * Companion page slot + stage quick commands for the standard harness.
 * Renders nothing when no page is open and no commands are visible.
 *
 * Mobile: pages default to modal. Desktop project: inline beside chat.
 */
export function AgentCompanionChrome(props: ComponentProps<typeof ReadyAgentCompanionChrome>) {
  return useCompanionBootPending() ? null : <ReadyAgentCompanionChrome {...props} />
}

function ReadyAgentCompanionChrome({
  onRunCommand,
  onUiCommand,
  disabledCommandIds,
  pressedCommandIds,
  commandPlacement = 'auto',
  showCommands = true,
  pageBody,
}: {
  onRunCommand?: (prompt: string) => void
  onUiCommand?: (cmd: QuickCommandDef) => void
  disabledCommandIds?: readonly string[]
  pressedCommandIds?: readonly string[]
  /** auto: foot when modal open, else bubble/toolbar. */
  commandPlacement?: 'auto' | 'bubble' | 'foot' | 'toolbar' | 'none'
  showCommands?: boolean
  /** Override slot body for the open page (create wires idea/plan panels). */
  pageBody?: ReactNode
}) {
  const t = useT()
  const page = useCompanionPage()
  const commands = useVisibleCommands()
  const stageId = useActiveStage()
  usePageBodiesRevision()
  usePageHeadsRevision()
  if (!page && commands.length === 0) return null

  const desktop = isHostUiDesktop()
  const presentation = page?.presentation ?? (desktop ? 'inline' : 'modal')
  const isModal = Boolean(page) && presentation === 'modal'
  const isFullscreen = Boolean(page) && presentation === 'fullscreen'
  const disabled = new Set(disabledCommandIds ?? [])
  const pressed = new Set(pressedCommandIds ?? [])

  const placement: 'bubble' | 'foot' | 'toolbar' | 'none' =
    commandPlacement === 'auto'
      ? isModal
        ? 'foot'
        : desktop
          ? 'toolbar'
          : 'bubble'
      : (commandPlacement satisfies Exclude<
          typeof commandPlacement,
          'auto'
        >)

  const body =
    pageBody ?? (page ? getCompanionPageBody(page.id) : null) ??
    (typeof page?.body === 'string' ? page.body : null)

  const commandsNode =
    showCommands && placement !== 'none' && commands.length > 0 ? (
      <CommandStrip
        commands={commands}
        placement={placement}
        disabledIds={disabled}
        pressedIds={pressed}
        onRunCommand={onRunCommand}
        onUiCommand={onUiCommand}
      />
    ) : null

  return (
    <aside
      className={`sepzok-companion-chrome${isModal ? ' is-modal' : ''}${isFullscreen ? ' is-fullscreen' : ''}`}
      data-testid="sepzok-companion-chrome"
      data-stage={stageId ?? ''}
      data-presentation={page ? presentation : ''}
      data-modal={isModal ? '1' : '0'}
    >
      {page ? (
        <div
          className={
            isFullscreen
              ? 'sepzok-companion-page-fullscreen'
              : isModal
                ? 'sepzok-companion-page-modal'
                : 'sepzok-companion-page'
          }
          data-testid={
            isFullscreen
              ? 'sepzok-companion-page-fullscreen'
              : isModal
                ? 'sepzok-companion-page-modal'
                : 'sepzok-companion-page'
          }
          data-page-id={page.id}
          role={isModal || isFullscreen ? 'dialog' : undefined}
          aria-modal={isModal || isFullscreen || undefined}
          aria-label={page.title}
          onClick={
            isModal
              ? (event) => {
                  if (event.target === event.currentTarget) {
                    companionPageApi.close()
                  }
                }
              : undefined
          }
        >
          <div
            className={
              isFullscreen
                ? 'sepzok-companion-page-fullscreen-panel'
                : isModal
                  ? 'sepzok-companion-page-modal-panel'
                  : 'sepzok-companion-page-inner'
            }
          >
            <div className="sepzok-companion-page-head">
              <strong className="sepzok-companion-page-head-title">{page.title}</strong>
              <div className="sepzok-companion-page-head-trail">
                {getCompanionPageHead(page.id)}
                <Button
                  size="sm"
                  variant="ghost"
                  data-testid="sepzok-companion-close-page"
                  onClick={() => companionPageApi.close()}
                >
                  {t('chrome.companion.closePage')}
                </Button>
              </div>
            </div>
            <div className="sepzok-companion-page-body">{body}</div>
            {isModal && placement === 'foot' ? commandsNode : null}
          </div>
        </div>
      ) : null}
      {!isModal || placement !== 'foot' ? commandsNode : null}
    </aside>
  )
}

/** Foot-only command strip when modal chrome owns the page elsewhere. */
export function AgentCompanionCommandStrip(props: ComponentProps<typeof ReadyAgentCompanionCommandStrip>) {
  return useCompanionBootPending() ? null : <ReadyAgentCompanionCommandStrip {...props} />
}

function ReadyAgentCompanionCommandStrip({
  placement = 'foot',
  disabledCommandIds,
  pressedCommandIds,
  onRunCommand,
  onUiCommand,
}: {
  placement?: 'bubble' | 'foot' | 'tabs' | 'steps' | 'head'
  disabledCommandIds?: readonly string[]
  pressedCommandIds?: readonly string[]
  onRunCommand?: (prompt: string) => void
  onUiCommand?: (cmd: QuickCommandDef) => void
}) {
  const visible = useVisibleCommands()
  const tier = stripTier(placement)
  const commands = tier
    ? visible.filter((cmd) => (cmd.tier ?? 'tab') === tier)
    : visible
  if (commands.length === 0) return null
  return (
    <CommandStrip
      commands={commands}
      placement={placement}
      disabledIds={new Set(disabledCommandIds ?? [])}
      pressedIds={new Set(pressedCommandIds ?? [])}
      onRunCommand={onRunCommand}
      onUiCommand={onUiCommand}
    />
  )
}
