import { editionFromFiles } from './digest.ts'
import {
  commitEdition,
  loadPackageEditions,
  tipEdition,
  type EditionStoreIo,
} from './store.ts'
import type { FeatureEdition, FeatureFiles } from './types.ts'

export function recordLocalFeatureEdition(input: {
  packageKey: string
  files: FeatureFiles
  packageVersion: string
  force?: boolean
  io?: EditionStoreIo
}): FeatureEdition | null {
  const pk = input.packageKey.trim()
  if (!pk) return null
  const io = input.io ?? {}
  const store = loadPackageEditions(pk, io)
  const tip = tipEdition(store)
  const parents = tip ? [tip.digest] : []
  const edition = editionFromFiles({
    files: input.files,
    packageVersion: input.packageVersion,
    parents,
  })
  if (!input.force && tip && tip.digest === edition.digest) return tip
  commitEdition(pk, edition, io)
  return edition
}
