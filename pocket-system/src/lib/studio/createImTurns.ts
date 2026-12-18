export {
  CREATE_IM_RESULT_KINDS,
  createImOpUser,
  formatPrefsSnapshotChips,
  formatPrefsDeltaLine,
  formatPrefsSnapshotForLlm,
  createChoiceMessage,
  lastVisibleTranscriptMessage,
  createImResult,
  createImHint,
  shouldAppendCreateHint,
  ideaOpinionContent,
  isCreateImActionTarget,
  hasUserChatTurns,
  hasCreateConversationProgress,
  readForegroundComposerText,
} from './createImMessages.ts'
export type {
  CreateImResultKind,
} from './createImMessages.ts'

export {
  hasPrefsChoiceSnapshot,
  isChoiceSourceMessage,
  isPrefsChoiceMessage,
  planChoiceSnapshotWrite,
  applyChoiceSnapshotWrite,
  planPrefsChoiceWrite,
  applyPrefsChoiceWrite,
  planScopeSnapshotWrite,
  applyScopeSnapshotWrite,
} from './createImSnapshots.ts'
export type {
  ChoiceSnapshotWrite,
} from './createImSnapshots.ts'

export {
  buildIdeaCardText,
  formatUseIdeaTranscript,
  formatUseIdeaWithBodyTranscript,
  formatUseIdeaAgentText,
  planUseIdeaSend,
  isUseIdeaTranscript,
  isCreateImAdoptUser,
  titleFromUseIdeaTranscript,
  hasIdeaAdoptAfter,
  resolveUseIdeaMessage,
  listAdoptableIdeaCards,
  resolveUseIdeaFromComposer,
  looksLikeAdoptIdeaText,
  ideaTitleFromCard,
  uniqueIdeaFollowUpChat,
  ideaCardPostedAfterLastUser,
  ideaGoalFromCard,
  isIdeaCardPlaceholder,
  isCompletedIdeaCard,
  hasCompletedIdeaCard,
  ideaPlaceholderTitle,
  buildIdeaPlaceholderCard,
  paintIdeaPlaceholder,
  dropIdeaPlaceholder,
  buildBriefCardText,
  briefFollowUpsDetail,
  parseBriefFollowUps,
} from './createImIdeaCards.ts'

export {
  isCreateImKind,
  shouldSeedCreateCategoryAsk,
  ideaCategoryIdsFromDraft,
  ideaTopicIdsFromDraft,
  toggleSelectedId,
  applyScopePick,
  collapseScopeSelection,
  canFireLucky,
  shouldShowCreateLuckyLanding,
  shouldShowChatInspireEntry,
  shouldHideCreateIdeaBar,
  shouldShowCreateImActionBar,
  shouldMatchCreateImIntentOnSend,
  resolveLuckyTap,
  shouldClearIdeaScopeOnDraft,
  shouldCloseIdeaScopeAfterIdea,
  shouldCloseIdeaScopeOnIntent,
  shouldRecordScopePick,
  emptyIdeaScopeDraft,
  categoryAskDetail,
  isCustomPickId,
  categoryPickUserLabel,
  createImCascadeParentLabel,
  resolveCreateImCategoryCascade,
  resolveCategoryPick,
  parseCategoryAsk,
} from './createImScope.ts'
export type {
  CreateImCategoryAsk,
} from './createImScope.ts'

export {
  collapseIdeaScopeSelection,
  pruneTopicIdsForCategories,
} from './createImScopeTopics.ts'

export {
  rememberTypedCreateBrief,
  retargetTypedCreateBrief,
  recallTypedCreateBrief,
  shouldKeepTypedCreateBrief,
  adoptMakeChoiceContent,
  lastUserChatContent,
  shouldAppendUserChat,
  paintStudioUserChat,
  shouldPaintStudioSendUserChat,
  dropLastMatchingUserChat,
  paintStudioPlanChoice,
} from './createImUserChat.ts'

export {
  IDEA_HISTORY_CAP,
  IDEA_HISTORY_NOTE_LEN,
  isIdeaHistorySkipLabel,
  collectIdeaUserNotes,
  collectPriorIdeaExclusions,
  ideaLuckyScopeKey,
  shouldResetIdeaLuckyFreshness,
} from './createImIdeaHistory.ts'
