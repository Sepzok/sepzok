/**
 * Full create-guide category/topic tables from the direction catalog (heavy).
 */

import { listDirectionNodes } from './directionTaxonomy/index.ts'
import {
  directionCategoryId,
  directionTopicId,
  VOXEL_WORLD_TOPIC_ID,
  type CreateGuideCategory,
  type CreateGuideTopic,
} from './taxonomyCore.ts'

function buildGuideTables(): {
  categories: CreateGuideCategory[]
  topics: CreateGuideTopic[]
} {
  const categories: CreateGuideCategory[] = []
  const topics: CreateGuideTopic[] = []
  const roots = listDirectionNodes({ limit: 8 }).nodes
  for (const l0 of roots) {
    const l1s = listDirectionNodes({ parentId: l0.id, limit: 80 }).nodes
    for (const l1 of l1s) {
      const catId = directionCategoryId(l1.tree, l1.labelZh)
      categories.push({
        id: catId,
        titleZh: l1.labelZh,
        titleEn: l1.labelEn,
        tree: l1.tree,
      })
      const l2s = listDirectionNodes({ parentId: l1.id, limit: 80 }).nodes
      for (const l2 of l2s) {
        topics.push({
          id: directionTopicId(l1.tree, l1.labelZh, l2.labelZh),
          category: catId,
          titleZh: l2.labelZh,
          titleEn: l2.labelEn,
          heavy: l1.labelZh === '创意' && l2.labelZh === '立体',
        })
      }
      if (l1.tree === 'game' && l1.labelZh === '生存建造') {
        topics.push({
          id: VOXEL_WORLD_TOPIC_ID,
          category: catId,
          titleZh: '方块世界',
          titleEn: 'Voxel',
          voxel: true,
        })
      }
    }
  }
  return { categories, topics }
}

const GUIDE_TABLES = buildGuideTables()

export const CREATE_GUIDE_CATEGORIES: readonly CreateGuideCategory[] =
  GUIDE_TABLES.categories
export const CREATE_GUIDE_TOPICS: readonly CreateGuideTopic[] = GUIDE_TABLES.topics