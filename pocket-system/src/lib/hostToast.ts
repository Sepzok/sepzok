/** Ephemeral host toast — fixed overlay, must not take document flow.
 *  In-flow messages belong on `Notice` (`src/lib/notice.ts`). */
export const HOST_TOAST_CLASS = 'host-toast'

/** Error tone modifier (danger background). */
export const HOST_TOAST_ERROR_CLASS = 'is-error'

/** Sit above Studio chrome (dock z-index 43, create overlays ~90). */
export const HOST_TOAST_OVER_APP_CLASS = 'is-over-app'

/** Auto-dismiss delay for host toasts (success and error). */
export const HOST_TOAST_AUTO_DISMISS_MS = 2500

/** Failures stay a little longer so the reason can be read. */
export const HOST_TOAST_ERROR_AUTO_DISMISS_MS = 3500

export type HostToastTone = 'ok' | 'error'
