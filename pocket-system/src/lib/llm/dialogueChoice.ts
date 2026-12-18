import type { ApiSettings } from '../../types.ts'

/** Only a confirmed settings choice overrides a legacy priority. Studio can
 * subsequently replace the binding, in which case the marker no longer applies. */
export function explicitDialogueProvider(settings: Pick<ApiSettings, 'configSets' | 'capability'>) {
  if (settings.capability && settings.capability !== 'text') return undefined
  const set = Object.values(settings.configSets ?? {}).find((entry) => entry.isDefault)
  const choice = set?.dialogueChoice
  const bound = set?.bindings.text?.standard
  return choice && choice.providerId === bound?.providerId && choice.modelId === bound.modelId
    ? choice.providerId : undefined
}
