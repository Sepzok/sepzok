export const FEEDBACK_DIAGNOSTIC_SURFACES = ['studio', 'home-chat'] as const
export type FeedbackDiagnosticSurface =
  (typeof FEEDBACK_DIAGNOSTIC_SURFACES)[number]

export function isFeedbackDiagnosticSurface(
  value: unknown,
): value is FeedbackDiagnosticSurface {
  return (
    typeof value === 'string' &&
    (FEEDBACK_DIAGNOSTIC_SURFACES as readonly string[]).includes(value)
  )
}