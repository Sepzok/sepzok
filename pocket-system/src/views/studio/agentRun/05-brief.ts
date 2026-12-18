import { useEffect } from 'react'
import type { PickedImage } from '../../../lib/pickImageFiles'
import { seedCreatePlanOnApp } from '../../../lib/studio/createPlan.ts'
import { applyHostMakeOnApp } from '../../../lib/studio/studioEvents/index.ts'
import { briefInputFromDraft, buildLocalCreateBrief, defaultCompleteBrief, formatCreateBriefMinutes, isCreateBriefLocallyComplete, resolveConfirmCreateBrief, resolveCreateBrief } from '../../../lib/studio/createBrief.ts'
import { briefFollowUpsDetail, buildBriefCardText, createChoiceMessage, createImResult, lastUserChatContent, paintStudioUserChat } from '../../../lib/studio/createImTurns.ts'
import { getLocale } from '../../../lib/i18n/runtime.ts'
import { appendMessageToApp } from '../../../lib/studioPersist'

export function createStudioBrief(scope: any) {

  const {
    createBriefActiveRef,
    setCreateBriefActive,
    createBriefAbortRef,
    createBriefHeldRef,
    createBriefReadyRef,
    createBriefDoneRef,
    setCreateBrief,
    hostRef,
    lastBriefRecapRef,
    persistLiveApp,
    persist,
    send,
  } = scope

  const setBriefActive = (next: boolean) => {
    createBriefActiveRef.current = next
    setCreateBriefActive(next)
  }

  const clearCreateBrief = () => {
    createBriefAbortRef.current?.abort()
    createBriefAbortRef.current = null
    createBriefHeldRef.current = null
    createBriefReadyRef.current = false
    createBriefDoneRef.current = false
    setBriefActive(false)
    setCreateBrief(null)
  }

  async function startCreateBrief(opts: { text: string; images: PickedImage[] }) {
    const h = hostRef.current
    createBriefAbortRef.current?.abort()
    const ac = new AbortController()
    createBriefAbortRef.current = ac
    createBriefHeldRef.current = { text: opts.text, images: opts.images }
    createBriefDoneRef.current = false
    const draft = h.getCreateDraft?.()
    const locale = getLocale() === 'en' ? 'en' : 'zh-CN'
    const input = briefInputFromDraft(opts.text, draft, locale)
    const local = buildLocalCreateBrief(input)
    createBriefReadyRef.current = true
    lastBriefRecapRef.current = local.recap
    setBriefActive(true)
    setCreateBrief({
      recap: local.recap,
      followUps: local.followUps,
      loading: false,
      minutesMin: local.minutesMin,
      minutesMax: local.minutesMax,
    })
    h.setPromptFilledHint(false)
    h.setDraft('')
    h.setDraftImages([])
    const attachments = opts.images.length ? opts.images : undefined
    let nextApp = paintStudioUserChat(h.appRef.current, opts.text, attachments)
    const etaLine = (min: number, max: number) =>
      h.tr('chrome.createGuide.brief.eta', {
        minutes: formatCreateBriefMinutes(min, max),
      })
    const card = createImResult(
      'brief',
      buildBriefCardText(local.recap, etaLine(local.minutesMin, local.minutesMax)),
      { detail: briefFollowUpsDetail(local.followUps) },
    )
    nextApp = appendMessageToApp(nextApp, card)
    h.appRef.current = nextApp
    h.onAppChange(nextApp)
    persistLiveApp()
    if (isCreateBriefLocallyComplete(input) || ac.signal.aborted) return
    try {
      const result = await resolveCreateBrief({
        input,
        complete: defaultCompleteBrief,
        signal: ac.signal,
        appId: h.appRef.current.id,
      })
      if (ac.signal.aborted) return
      lastBriefRecapRef.current = result.recap
      setCreateBrief({
        recap: result.recap,
        followUps: result.followUps,
        loading: false,
        minutesMin: result.minutesMin,
        minutesMax: result.minutesMax,
      })
      await h.replaceTranscript(card.id, {
        content: buildBriefCardText(
          result.recap,
          etaLine(result.minutesMin, result.minutesMax),
        ),
        detail: briefFollowUpsDetail(result.followUps),
      })
    } catch (err) {
      if (
        ac.signal.aborted ||
        (err instanceof DOMException && err.name === 'AbortError') ||
        (err instanceof Error && err.name === 'AbortError')
      ) {
        return
      }
    }
  }

  const confirmCreateBrief = () => {
    const h = hostRef.current
    const held = createBriefHeldRef.current
    const confirmed = resolveConfirmCreateBrief({
      ready: createBriefReadyRef.current,
      heldText: held?.text || lastUserChatContent(h.appRef.current.messages),
      draftText: h.draft,
    })
    if (!confirmed) return
    const text = confirmed.text
    if (!createBriefReadyRef.current) {
      const locale = getLocale() === 'en' ? 'en' : 'zh-CN'
      const local = buildLocalCreateBrief(
        briefInputFromDraft(text, h.getCreateDraft?.(), locale),
      )
      lastBriefRecapRef.current = lastBriefRecapRef.current || local.recap
      createBriefReadyRef.current = true
    }
    createBriefDoneRef.current = true
    setBriefActive(false)
    setCreateBrief(null)
    const seeded = applyHostMakeOnApp(
      seedCreatePlanOnApp(h.appRef.current, {
        text,
        recap: lastBriefRecapRef.current,
      }),
    )
    if (seeded !== h.appRef.current) {
      h.appRef.current = seeded
      h.onAppChange(seeded)
      void persist(seeded)
    }
    void h
      .appendTranscript(
        createChoiceMessage({
          source: 'brief',
          content: text,
        }),
      )
      .then(() =>
        send({
          skipBrief: true,
          skipCustomWrap: true,
          skipUserMessage: true,
          text,
          images: held?.images ?? h.draftImages,
        }),
      )
  }

  return { setBriefActive, clearCreateBrief, startCreateBrief, confirmCreateBrief }
}

export function useStudioBriefAppEffect(scope: any) {

  const {
    createBriefAppIdRef,
    app,
    clearCreateBrief,
    createSpendOpenRef,
  } = scope

  useEffect(() => {
    if (createBriefAppIdRef.current === app.id) return
    if (createBriefAppIdRef.current != null) clearCreateBrief()
    createBriefAppIdRef.current = app.id
    createSpendOpenRef.current = false
  }, [app.id])

}
