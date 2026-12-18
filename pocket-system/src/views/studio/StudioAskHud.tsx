import { useEffect, useState } from 'react'
import { Button } from '../../components/Button'
import { ChoiceReplyField } from '../../components/ChoiceReplyField'
import {
  resolveAskChips,
  type AskChipId,
  type AskPurpose,
} from '../../lib/agent/askResume'
import { useT } from '../../lib/i18n/react'
import {
  studioAskChipsDisabled,
  studioAskShowsReport,
  type StudioAskActions,
  type StudioHudAsk,
} from './studioModifyTypes'
import { StudioAskRemember } from './StudioAskRemember'
import type { AskTableRow } from '../../lib/agent/askRows.ts'

export function StudioAskTable({ rows }: { rows: AskTableRow[] }) {
  if (!rows.length) return null
  return (
    <table className="studio-ask-table">
      <tbody>
        {rows.map((row) => (
          <tr key={`${row.label}:${row.detail}`}>
            <th scope="row">{row.label}</th>
            <td>{row.detail}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export type StudioAskHomeActions = {
  addLabel?: string
  packLabel?: string
  laterLabel?: string
  pinBusy?: boolean
  onAdd?: () => void
  onPack?: () => void
  onLater?: () => void
}

export function StudioHomeOfferRow({
  homeActions,
  disabled,
}: {
  homeActions: StudioAskHomeActions
  disabled?: boolean
}) {
  if (!homeActions.addLabel && !homeActions.packLabel) return null
  const locked = Boolean(disabled)
  return (
    <div className="host-action-bar">
      {homeActions.addLabel ? (
        <Button
          size="sm"
          variant="ghost"
          data-kind="command"
          disabled={locked || Boolean(homeActions.pinBusy)}
          onClick={() => homeActions.onAdd?.()}
        >
          {homeActions.addLabel}
        </Button>
      ) : null}
      {homeActions.packLabel ? (
        <Button
          size="sm"
          variant="ghost"
          data-kind="command"
          disabled={locked}
          onClick={() => homeActions.onPack?.()}
        >
          {homeActions.packLabel}
        </Button>
      ) : null}
      {homeActions.laterLabel ? (
        <Button
          size="sm"
          variant="ghost"
          data-kind="command"
          disabled={locked}
          onClick={() => homeActions.onLater?.()}
        >
          {homeActions.laterLabel}
        </Button>
      ) : null}
    </div>
  )
}

export function StudioAskOptions({
  ask,
  busy,
  disabled,
  variant = 'ghost',
  onAnswerAsk,
  onReport,
  homeActions,
}: {
  ask: {
    purpose?: AskPurpose
    options?: string[]
    question?: string
    acceptLabel?: string
    continueEditLabel?: string
    layoutAsk?: boolean
  }
  busy: boolean
  disabled?: boolean
  variant?: 'ghost' | 'default'
  onAnswerAsk: (answer: string, chipId?: AskChipId) => void
  onReport?: () => void
  homeActions?: StudioAskHomeActions
}) {
  const tr = useT()
  const [customOpen, setCustomOpen] = useState(false)
  const [customText, setCustomText] = useState('')
  useEffect(() => {
    setCustomOpen(false)
    setCustomText('')
  }, [ask.purpose, ask.options?.join('\0'), ask.question])
  const chips = resolveAskChips(ask, {
    accept: ask.acceptLabel || tr('studio.ask.accept'),
    continueEdit: ask.continueEditLabel || tr('studio.ask.continueEdit'),
  })
  const showCustom = ask.purpose === 'choice' || ask.purpose === 'plan'
  const showReport = studioAskShowsReport(ask, onReport)
  const showHome = Boolean(homeActions?.addLabel || homeActions?.packLabel)
  const isFeedback = ask.purpose === 'feedback'
  if (!chips.length && !showReport && !showCustom && !showHome) return null
  const chipsLocked = studioAskChipsDisabled(busy, ask.purpose, disabled)
  const chipButtons = chips.map((chip) => (
    <Button
      key={`${chip.id}:${chip.label}`}
      size="sm"
      variant={chip.id === 'accept' ? 'primary' : variant}
      data-kind={chip.id === 'accept' ? 'command' : 'form'}
      disabled={chipsLocked}
      onClick={() => void onAnswerAsk(chip.label, chip.id)}
    >
      {chip.label}
    </Button>
  ))
  return (
    <div className="studio-ask-stack">
      {isFeedback && chips.length ? (
        <div className="host-action-bar">{chipButtons}</div>
      ) : null}
      {!isFeedback && (chips.length || showCustom) ? (
        <div className="studio-ask-options">
          {chipButtons}
          {showCustom && !customOpen ? (
            <Button
              size="sm"
              variant={variant}
              data-kind="form"
              disabled={chipsLocked}
              onClick={() => setCustomOpen(true)}
            >
              {tr('studio.ask.custom')}
            </Button>
          ) : null}
          {showCustom && customOpen ? (
            <ChoiceReplyField
              value={customText}
              onChange={setCustomText}
              placeholder={tr('studio.ask.customPlaceholder')}
              disabled={chipsLocked}
              ariaLabel={tr('studio.ask.custom')}
              onSubmit={(text) => {
                const next = text.trim()
                if (!next) return
                void onAnswerAsk(next)
              }}
            />
          ) : null}
        </div>
      ) : null}
      {showReport ? (
        <div className="host-action-bar">
          <button
            type="button"
            className="host-action-dismiss"
            disabled={chipsLocked}
            onClick={() => onReport?.()}
          >
            {tr('studio.report.action')}
          </button>
        </div>
      ) : null}
      {showHome && homeActions ? (
        <StudioHomeOfferRow homeActions={homeActions} disabled={chipsLocked} />
      ) : null}
    </div>
  )
}

export function StudioAskHud({
  hudAsk,
  busy,
  awaitingUser,
  onAnswerAsk,
  onReport,
  onDismissAsk,
  remember,
  homeActions,
}: {
  hudAsk: StudioHudAsk
  remember?: {
    checked: boolean
    label: string
    onChange: (next: boolean) => void
  }
  homeActions?: StudioAskHomeActions
} & StudioAskActions) {
  const tr = useT()
  return (
    <div
      className={
        hudAsk.rows?.length ? 'studio-ask-hud has-table' : 'studio-ask-hud'
      }
      role="region"
      aria-label={tr('studio.msg.role.ask')}
    >
      <div className="bubble bubble-assistant bubble-ask">
        <div className="bubble-body">{hudAsk.question}</div>
        {hudAsk.rows?.length ? <StudioAskTable rows={hudAsk.rows} /> : null}
        <StudioAskOptions
          ask={hudAsk}
          busy={busy}
          disabled={!awaitingUser && hudAsk.purpose !== 'plan'}
          onAnswerAsk={onAnswerAsk}
          onReport={onReport}
          homeActions={homeActions}
        />
        {remember ? (
          <StudioAskRemember
            checked={remember.checked}
            label={remember.label}
            onChange={remember.onChange}
          />
        ) : null}
        <button
          type="button"
          className="studio-ask-dismiss"
          onClick={() => void onDismissAsk()}
        >
          {tr('studio.ask.dismiss')}
        </button>
      </div>
    </div>
  )
}
