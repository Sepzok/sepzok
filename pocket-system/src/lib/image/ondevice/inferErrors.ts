export class OnDeviceImageError extends Error {
  readonly code: string
  readonly detail?: string
  constructor(message: string, code = 'ondevice_image', detail?: string) {
    super(message)
    this.name = 'OnDeviceImageError'
    this.code = code
    if (detail) this.detail = detail
  }
}
