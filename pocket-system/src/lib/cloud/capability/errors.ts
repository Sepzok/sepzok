export class CloudCapabilityError extends Error {
  readonly code: string
  readonly status?: number

  constructor(message: string, code: string, status?: number) {
    super(message)
    this.name = 'CloudCapabilityError'
    this.code = code
    this.status = status
  }
}

export function cloudCapLoginRequired(): CloudCapabilityError {
  return new CloudCapabilityError('需要先登录线上服务', 'login_required', 401)
}

export function cloudCapNoProvider(): CloudCapabilityError {
  return new CloudCapabilityError('没有可用的云端能力供应商', 'no_provider', 503)
}

/** More than one cloud provider is signed in and the row has no providerId. */
export function cloudCapAmbiguousProvider(): CloudCapabilityError {
  return new CloudCapabilityError(
    '无法确定云端提供方，请从云端列表重新打开',
    'ambiguous_provider',
    409,
  )
}

export function cloudCapLibraryRetired(): CloudCapabilityError {
  return new CloudCapabilityError(
    '云端活目录已停用；请用本机或已认领的随造 peer',
    'library_retired',
    410,
  )
}
