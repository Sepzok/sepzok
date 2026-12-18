import type { ByokPresetCatalogEntry } from '../../../src/lib/llm/byokPresetCatalog.ts'
import manifest from '../plugin.json' with { type: 'json' }

/** Catalog row for the generated preset array. */
export const catalogPreset = {
  ...manifest.preset,
  pluginId: manifest.id,
} as ByokPresetCatalogEntry
