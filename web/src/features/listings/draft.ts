import type { ListingValues } from './listing-values'

const keyOf = (draftKey: string) => `listing-draft:${draftKey}`

type Saved = { userId: string; values: ListingValues }

/** Nháp chỉ trả lại cho đúng người đã nhập; người khác dùng chung máy thì nháp cũ bị xóa. */
export function readDraft(userId: string, draftKey: string): ListingValues | undefined {
  try {
    const saved = JSON.parse(sessionStorage.getItem(keyOf(draftKey)) ?? 'null') as Saved | null
    if (saved?.userId === userId) return saved.values
  } catch {
    // Nháp hỏng thì coi như không có.
  }
  dropDraft(draftKey)
  return undefined
}

export function saveDraft(userId: string, draftKey: string, values: ListingValues) {
  sessionStorage.setItem(keyOf(draftKey), JSON.stringify({ userId, values } satisfies Saved))
}

export const dropDraft = (draftKey: string) => sessionStorage.removeItem(keyOf(draftKey))
