export const FEEDBACK_LIST_PAGE_SIZE = 10

export function feedbackListPageCount(
  total: number,
  pageSize = FEEDBACK_LIST_PAGE_SIZE,
): number {
  if (total <= 0 || pageSize <= 0) return 1
  return Math.ceil(total / pageSize)
}

export function clampFeedbackListPage(
  page: number,
  total: number,
  pageSize = FEEDBACK_LIST_PAGE_SIZE,
): number {
  const pages = feedbackListPageCount(total, pageSize)
  if (!Number.isFinite(page) || page < 1) return 1
  return Math.min(Math.floor(page), pages)
}

export function sliceFeedbackListPage<T>(
  items: readonly T[],
  page: number,
  pageSize = FEEDBACK_LIST_PAGE_SIZE,
): T[] {
  const current = clampFeedbackListPage(page, items.length, pageSize)
  const start = (current - 1) * pageSize
  return items.slice(start, start + pageSize)
}
