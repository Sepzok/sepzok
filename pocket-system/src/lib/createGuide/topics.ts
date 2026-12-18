/** Topic tags for empty-create idea generation (not finished templates). */

export type {
  CreateDomainId,
  CreateGuideCategory,
  CreateGuideCategoryId,
  CreateGuideTopic,
  CreateTopicId,
  StorePickId,
} from './taxonomy.ts'
export {
  CREATE_GUIDE_CATEGORIES,
  CREATE_GUIDE_TOPICS,
  CUSTOM_STORE_ID,
  VOXEL_WORLD_TOPIC_ID,
  categoriesForGuide,
  categoryById,
  getTopicById,
  isCreateDomainId,
  isCustomStoreId,
  isGameCreateDomain,
  pickRandomTopic,
  picksVoxelWorldTopic,
  storeCategoryLabel,
  storeTopicLabel,
  topicIsListed,
  topicsForCategories,
  topicsForCategory,
  topicsForGuide,
} from './taxonomy.ts'
export type { TopicGuideOpts } from './taxonomy.ts'

import {
  categoriesForGuide,
  type CreateDomainId,
  type CreateGuideCategory,
  type TopicGuideOpts,
} from './taxonomy.ts'

export type IdeaCategoryId = CreateDomainId

export function ideaCategoriesForGuide(opts?: TopicGuideOpts): CreateGuideCategory[] {
  return categoriesForGuide(opts)
}
