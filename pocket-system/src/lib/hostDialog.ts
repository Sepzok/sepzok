export type HostDialogRequest = {
  title: string
  body: string
  confirmLabel: string
  cancelLabel?: string
  danger?: boolean
  alert?: boolean
  /** Middle button between cancel and confirm (danger styled). Choice dialogs only. */
  secondaryLabel?: string
}

/** confirm = primary, secondary = middle (danger), cancel = dismiss / back. */
export type HostDialogChoice = 'confirm' | 'secondary' | 'cancel'

type Pending = HostDialogRequest & { resolve: (choice: HostDialogChoice) => void }

let pushDialog: ((pending: Pending) => void) | null = null

/** Tests install a resolver. Production uses HostDialogHost. */
export function __setHostDialogHandlerForTests(
  handler: ((pending: Pending) => void) | null,
): void {
  pushDialog = handler
}

export function bindHostDialog(push: ((pending: Pending) => void) | null): void {
  pushDialog = push
}

/** Three-way choice with the host Modal. No host mounted → cancel (does not proceed). */
export function requestHostChoice(req: HostDialogRequest): Promise<HostDialogChoice> {
  return new Promise((resolve) => {
    if (!pushDialog) {
      resolve('cancel')
      return
    }
    pushDialog({ ...req, resolve })
  })
}

/** Confirm with the host Modal. No host mounted → false (does not proceed). */
export function requestHostConfirm(req: HostDialogRequest): Promise<boolean> {
  return requestHostChoice({ ...req, secondaryLabel: undefined }).then(
    (choice) => choice === 'confirm',
  )
}

/** Alert with the host Modal (confirm only). */
export function requestHostAlert(
  req: Omit<HostDialogRequest, 'alert' | 'cancelLabel'>,
): Promise<void> {
  return requestHostConfirm({ ...req, alert: true }).then(() => undefined)
}
