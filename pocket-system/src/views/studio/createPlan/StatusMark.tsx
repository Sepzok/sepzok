import type { CreatePlanItem } from '../../../lib/studio/createPlan.ts'

function checkClassName(
  status: CreatePlanItem['status'] | 'todo' | 'done' | 'dropped',
  pulse: boolean,
): string {
  return [
    'studio-create-plan-check',
    status === 'done' ? 'is-done' : '',
    status === 'dropped' ? 'is-skipped' : '',
    pulse ? 'is-pulse' : '',
  ]
    .filter(Boolean)
    .join(' ')
}

export function StatusMark({
  status,
  onToggle,
  pulse = false,
}: {
  status: CreatePlanItem['status'] | 'todo' | 'done' | 'dropped'
  onToggle?: () => void
  /** Soft ring while this row is the active making step. */
  pulse?: boolean
}) {
  const activePulse = pulse || status === 'doing'
  if (onToggle) {
    return (
      <button
        type="button"
        className={checkClassName(status, activePulse)}
        data-status={status}
        data-testid="create-plan-item-check"
        aria-pressed={status === 'done'}
        onClick={onToggle}
      />
    )
  }
  return (
    <span
      className={checkClassName(status, activePulse)}
      data-status={status}
      aria-hidden
    />
  )
}

