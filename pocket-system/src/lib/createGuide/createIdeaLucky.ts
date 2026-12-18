/** Lucky / custom topic helpers — no direction catalog chunk. */

import {
  isCreateDomainId,
  isCustomStoreId,
  type CreateGuideCategoryId,
} from './taxonomyCore.ts'

export type IdeaCategoryId = CreateGuideCategoryId

export type IdeaCustomTopic = {
  categoryTitle: string
  topicTitle: string
  categoryId?: IdeaCategoryId
}

/** Empty 「其他」 is not a filled custom — lucky must not send the fallback label. */
export function luckyCustomTopic(opts: {
  categoryId: string | null | undefined
  topicId: string | null | undefined
  categoryCustom: string
  topicCustom: string
}): IdeaCustomTopic | null {
  if (!isCustomStoreId(opts.categoryId) && !isCustomStoreId(opts.topicId)) {
    return null
  }
  const categoryTitle = opts.categoryCustom.trim()
  const topicTitle = opts.topicCustom.trim()
  if (!categoryTitle && !topicTitle) return null
  return {
    categoryTitle: categoryTitle || topicTitle,
    topicTitle: topicTitle || categoryTitle,
    categoryId:
      opts.categoryId && isCreateDomainId(opts.categoryId)
        ? opts.categoryId
        : undefined,
  }
}