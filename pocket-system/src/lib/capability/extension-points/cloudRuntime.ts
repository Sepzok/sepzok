import { getCloudSessionToken, isCloudEnabled } from '../../cloud/index.ts'
import { prefersOfficialCloud } from '../../cloud/preferOfficialCloud.ts'
import type { RuntimeFieldContext } from '../runtimeFieldContext.ts'

export function readCloudEnabled(_ctx: RuntimeFieldContext): boolean {
  return isCloudEnabled()
}

export function readHasCloudSession(_ctx: RuntimeFieldContext): boolean {
  return Boolean(getCloudSessionToken())
}

export function readPreferOfficialCloud(_ctx: RuntimeFieldContext): boolean {
  return prefersOfficialCloud()
}
