import type { AskChipId } from '../../lib/agent/askResume.ts'
import {
  shouldShowProgressGateAsk,
  type StudioProgressGate,
} from '../../lib/studio/progressGate.ts'
import { StudioAskOptions } from './StudioAskHud'
import { StudioContinueBar } from './StudioContinueBar'

export function StudioProgressGateBar({
  gate,
  busy,
  hudAskVisible,
  onAnswerAsk,
  onReport,
  onContinue,
  onDismissContinue,
}: {
  gate: StudioProgressGate
  busy: boolean
  hudAskVisible?: boolean
  onAnswerAsk: (answer: string, chipId?: AskChipId) => void
  onReport?: () => void
  onContinue: () => void
  onDismissContinue: () => void
}) {
  if (gate.kind === 'none') return null
  if (
    gate.kind === 'ask' &&
    !shouldShowProgressGateAsk(gate, busy, { hudAskVisible })
  ) {
    return null
  }
  if (gate.kind === 'continue') {
    return (
      <StudioContinueBar
        pending={gate.pending}
        onContinue={onContinue}
        onDismiss={onDismissContinue}
      />
    )
  }
  return (
    <div
      className="studio-continue-bar studio-progress-gate"
      data-progress-gate={gate.source}
      data-no-panel-drag=""
    >
      <p className="studio-continue-hint">{gate.ask.question}</p>
      <StudioAskOptions
        ask={gate.ask}
        busy={busy}
        onAnswerAsk={onAnswerAsk}
        onReport={onReport}
      />
    </div>
  )
}
