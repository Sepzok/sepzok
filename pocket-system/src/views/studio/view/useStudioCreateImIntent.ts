import { useStudioCreateImDispatch } from './useStudioCreateImDispatch.ts'

export function useStudioCreateImIntent(studioBag: Record<string, any>) {
  const dispatchCreateImIntent = useStudioCreateImDispatch(studioBag)

  return { dispatchCreateImIntent }
}
