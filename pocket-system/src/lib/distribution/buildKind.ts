import { injectedDistributionLabel } from '../capability/query.ts'

/** Native distribution bucket of the preview track (see `__sepzokDistribution`). */
export const PREVIEW_DISTRIBUTION = 'dev'

/** Pure predicate: test build = local dev server or the preview-track install. */
export function isTestBuildFor(input: {
  devServer: boolean
  distribution: string | null
}): boolean {
  return input.devServer || input.distribution === PREVIEW_DISTRIBUTION
}

export function isTestBuild(): boolean {
  return isTestBuildFor({
    devServer: import.meta.env?.DEV === true,
    distribution: injectedDistributionLabel(),
  })
}
