/**
 * User-facing create plan: what this version should do.
 * Host seeds locally; Agent updates via update_create_plan.
 * Not taskBrief (model compression / file names).
 */

export type {
  CreatePlanHintScope,
  CreatePlanItemStatus,
  CreatePlanNeedKind,
  CreatePlanNeed,
  CreatePlanOpinion,
  CreatePlanItem,
  CreatePlanGroupKind,
  CreatePlanGroup,
  CreatePlan,
  CreatePlanSeedInput,
  CreatePlanPatchNeed,
  CreatePlanPatchOpinion,
  CreatePlanPatchItem,
  CreatePlanPatchGroup,
  CreatePlanPatch,
} from './createPlanTypes.ts'

export {
  CREATE_PLAN_ITEM_STATUSES,
  CREATE_PLAN_MAX_ITEMS,
  CREATE_PLAN_MAX_ITEMS_PER_GROUP,
  CREATE_PLAN_MAX_GROUPS,
  CREATE_PLAN_FEATURES_GROUP_ID,
  CREATE_PLAN_FEATURES_GROUP_TITLE_ZH,
  CREATE_PLAN_META_GROUP_ID,
  CREATE_PLAN_STARTER_ITEM_ZH,
  CREATE_PLAN_STARTER_ITEM_EN,
  isCreatePlanItemStatus,
  isCreatePlanNeedKind,
  createPlanRegionGroups,
  createPlanFeatureItems,
} from './createPlanTypes.ts'

export {
  sanitizeCreatePlanText,
  createPlanItemsRestateText,
  isCreatePlanStarterItem,
  isCreatePlanBoilerplateLabel,
  isCreatePlanPlaceholderItems,
  createPlanQualityError,
  collapseCreatePlanCardText,
} from './createPlanText.ts'

export type { CreateMakePhase, CreateWorkPhase } from './createPlanState.ts'

export {
  hasUsableCreatePlan,
  isCreatePlanConfirmed,
  isCreateExecuteRequested,
  isCreateExecuting,
  createMakePhaseFromFlags,
  createMakePhase,
  shouldReplaceCreatePlan,
  mergePreservedCreatePlan,
  keepCreateExecuteOnApp,
  createWorkPhase,
  sealCreatePlanExecuteIfReady,
  shouldRevealCreatePlanSurface,
  shouldFlushCreatePlanDraft,
  planContentEqual,
  createPlanUnread,
  createPlanCardLines,
  markCreatePlanConfirmed,
} from './createPlanState.ts'

export type { CreatePlanIconChangeGate } from './createPlanIdentity.ts'

export {
  createPlanEdition,
  shouldShowCreatePlanMeta,
  isCreatePlanEditionSealed,
  createPlanNameStatus,
  createPlanDisplayName,
  createPlanDisplayIcon,
  parseCreatePlanIconHex,
  isCreatePlanIconReady,
  createPlanIconPaintKey,
  userPromptAllowsIconChange,
  createPlanIconChangeGate,
  shouldShowCreatePlanGoal,
  createPlanIconTickStatus,
  seedCreatePlanLockedIcon,
  createPlanPreviewTickStatus,
  isCreatePlanIconIdAllowed,
  parseCreatePlanIcon,
  createPlanIconArgError,
  createPlanIconSchemaEchoNote,
  createPlanIconSchemaEchoError,
} from './createPlanIdentity.ts'

export type { CreatePlanOpenItem } from './createPlanReceipts.ts'

export {
  createPlanCurrentItem,
  createPlanOpenItems,
  formatCreatePlanTickExample,
  formatCreatePlanItemsLine,
  formatCreatePlanToolReceipt,
  formatCreatePlanOpenItemsMessage,
  appendCreatePlanOpenItemsReceipt,
  createPlanFinishOpenItems,
  formatCreatePlanFinishOpenItemsMessage,
  appendCreatePlanFinishOpenItemsReceipt,
  sealCreatePlanEdition,
  openNextCreatePlanEdition,
  markCreatePlanPreviewPassed,
  setCreatePlanPreviewStatus,
  setCreatePlanIconStatus,
  createPlanFeatureItemsOpen,
  createPlanDroppedMissingReason,
  createPlanFinishItemsBlock,
  createPlanIconFinishBlock,
  formatCreatePlanIconRequiredMessage,
  createPlanHasOpenChecklist,
} from './createPlanReceipts.ts'

export type { CreatePlanChatConfirmCopy } from './createPlanChatConfirm.ts'

export {
  createPlanChatConfirmAsk,
  isCreatePlanChatConfirmIntent,
  isCreatePlanChatConfirmAsk,
  resolveCreatePlanChatConfirmAskAnswer,
  formatCreatePlanConfirmChoice,
  formatCreatePlanWriteFirstChoice,
  formatCreatePlanConfirmTranscript,
  waitingForCreatePlanConfirm,
  unconfirmedEmptyStarterFinishMessage,
} from './createPlanChatConfirm.ts'

export type { CreatePlanToolArgs } from './createPlanPatch.ts'

export {
  createPlanArgsReplaceStructure,
  createPlanPatchFromToolArgs,
  createPlanPatchFromBrief,
  isCreatePlanInputJunk,
  createPlanSkipReasonError,
  applyCreatePlanUpdate,
  markCreatePlanSeen,
} from './createPlanPatch.ts'

export {
  addCreatePlanItem,
  addCreatePlanGroup,
  removeCreatePlanItem,
  setCreatePlanItemLabel,
  setCreatePlanItemStatus,
  setCreatePlanGroupTitle,
  setCreatePlanGroupDescription,
  removeCreatePlanGroup,
  setCreatePlanItemNeeds,
  setCreatePlanItemOpinions,
  setCreatePlanGroupOpinions,
  setCreatePlanNeedOpinions,
  setCreatePlanMetaOpinions,
  cloneCreatePlan,
  setCreatePlanGoal,
  setCreatePlanName,
  setCreatePlanDescription,
  setCreatePlanIcon,
} from './createPlanEdit.ts'

export {
  formatCreateIterateSteerHint,
  formatCreatePlanHint,
  createPlanItemPrompt,
  formatCreatePlanCard,
  isCreatePlanMessage,
} from './createPlanHints.ts'

export {
  seedCreatePlan,
  seedCreatePlanOnApp,
  shouldBeginCreateMakingOnSend,
  shouldOpenNextCreatePlanEditionOnModifySend,
  openNextSealedCreatePlanOnApp,
  beginCreateMakingOnApp,
  shouldHostMakeCreatePlan,
  seedOrRefreshUnconfirmedPlanFromIdea,
  applyCreatePlanIdentityToApp,
  applyCreatePrefOrientationOnApp,
  confirmCreatePlanOnApp,
  createPlanSubmitPending,
  markCreatePlanSubmitted,
  formatCreatePlanSubmitPrompt,
  formatCreatePlanWriteFirstPrompt,
  formatCreatePlanStartPrompt,
  createPlanIdentityBlockMessage,
  formatCreatePlanSubmitLog,
  appendCreatePlanSubmitLog,
  applyCreatePlanSubmitOnApp,
  upsertCreatePlanMessage,
  applyCreatePlanOnApp,
} from './createPlanOnApp.ts'
