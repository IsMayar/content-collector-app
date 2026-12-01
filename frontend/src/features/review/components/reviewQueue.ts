import type {
  Item,
  Section,
} from '@/features/structure-editor/types/structure.types'

export type ReviewFilter = 'pending' | 'approved' | 'changes' | 'all'
export type ReviewEntry = {
  item: Item
  sectionId: string
  sectionTitle: string
}

export function reviewEntries(sections: Section[]): ReviewEntry[] {
  return sections
    .filter((section) => section.enabled)
    .flatMap((section) =>
      section.items
        .filter((item) => item.visible && item.enabled !== false)
        .map((item) => ({
          item,
          sectionId: section.id,
          sectionTitle: section.title,
        })),
    )
}

export function filterReviewEntries(
  entries: ReviewEntry[],
  filter: ReviewFilter,
  section: string,
  search: string,
) {
  const term = search.trim().toLowerCase()
  return entries.filter(
    ({ item, sectionId, sectionTitle }) =>
      (!section || sectionId === section) &&
      (!term ||
        (item.label + ' ' + sectionTitle).toLowerCase().includes(term)) &&
      (filter === 'all' ||
        (filter === 'pending' && item.state === 'SUBMITTED') ||
        (filter === 'approved' && item.state === 'APPROVED') ||
        (filter === 'changes' && item.state === 'CHANGES_REQUESTED')),
  )
}

export function nextPending(entries: ReviewEntry[], currentId: string) {
  const index = entries.findIndex(({ item }) => item.id === currentId)
  return (
    [...entries.slice(index + 1), ...entries.slice(0, Math.max(0, index))].find(
      ({ item }) => item.id !== currentId && item.state === 'SUBMITTED',
    )?.item.id || ''
  )
}
