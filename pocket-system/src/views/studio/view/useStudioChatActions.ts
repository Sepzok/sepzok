import { useCallback } from 'react'
import { cutStudioSegmentIfDue } from '../../../lib/chatTimeline/sendCut.ts'
import {
  shouldSkipNameSave,
  enqueuePersistChain,
  patchAppName,
} from '../../../lib/studioPersist'

export function useStudioChatActions(studioBag: Record<string, any>) {
  const {
    appRef,
    busyRef,
    enterChatPanel,
    ideaScopeOpenRef,
    nameDraft,
    persist,
    persistChain,
    setAgentTurn,
    setAutofixNote,
    setAwaitingUser,
    setCreatePage,
    setError,
    setIdeaScopeOpen,
    setMessageDetail,
    setNameDraft,
    setNewChatConfirmOpen,
    previewReload,
    setRuntimeErrors,
    setScopeSupplementOpen,
  } = studioBag
  const saveName = async () => {
    if (shouldSkipNameSave(appRef.current.name, nameDraft)) return
    const name = nameDraft.trim()
    persistChain.current = enqueuePersistChain(
      persistChain.current,
      async () => {
        if (shouldSkipNameSave(appRef.current.name, name)) return
        const next = patchAppName(appRef.current, name)
        if (next === appRef.current) return
        appRef.current = next
        const stamped = await persist(next)
        appRef.current = stamped
        setNameDraft(stamped.name)
      },
    )
    await persistChain.current
  }

  const startNewChat = useCallback(async () => {
    if (busyRef.current) return
    await persistChain.current.catch(() => {})
    const nextApp = await cutStudioSegmentIfDue(appRef.current, {
      force: true,
      running: busyRef.current,
    })
    if (nextApp === appRef.current) {
      setNewChatConfirmOpen(false)
      setError('')
      return
    }
    const stamped = await persist(nextApp)
    appRef.current = stamped
    persistChain.current = Promise.resolve()
    setAwaitingUser(false)
    setError('')
    setAgentTurn(0)
    setAutofixNote('')
    setNewChatConfirmOpen(false)
    setCreatePage('process')
    setIdeaScopeOpen(false)
    ideaScopeOpenRef.current = false
    setScopeSupplementOpen(false)
    enterChatPanel()
  }, [enterChatPanel, persist])
  const openMessageDetail = useCallback((title: string, content: string) => {
    setMessageDetail({ title, content })
  }, [])

  const refreshPreview = useCallback(() => {
    setRuntimeErrors([])
    previewReload.flush()
  }, [previewReload, setRuntimeErrors])
  return { saveName, startNewChat, openMessageDetail, refreshPreview }
}
