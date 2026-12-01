import { expect, it } from 'vitest'
import {
  filterReviewEntries,
  nextPending,
  reviewEntries,
} from '@/features/review/components/reviewQueue'
import type {
  Item,
  Section,
} from '@/features/structure-editor/types/structure.types'

function question(id: string, state: Item['state'], visible = true): Item {
  return {
    id,
    sectionId: 's',
    key: id,
    label: id,
    type: 'SHORT_TEXT',
    instructions: '',
    example: '',
    required: true,
    validation: {},
    visible,
    state,
    version: 1,
    sortOrder: 0,
    currentRevisionId: null,
  }
}
const section: Section = {
  id: 's',
  title: 'Business',
  key: 's',
  enabled: true,
  sortOrder: 0,
  items: [
    question('First', 'SUBMITTED'),
    question('Approved', 'APPROVED'),
    question('Second', 'SUBMITTED'),
    question('Hidden', 'SUBMITTED', false),
  ],
}
it('filters visible questions and finds the next pending answer without revisiting the current item', () => {
  const entries = reviewEntries([section])
  expect(entries).toHaveLength(3)
  expect(
    filterReviewEntries(entries, 'pending', '', '').map((e) => e.item.id),
  ).toEqual(['First', 'Second'])
  expect(
    filterReviewEntries(entries, 'all', 's', 'approved').map((e) => e.item.id),
  ).toEqual(['Approved'])
  expect(nextPending(entries, 'First')).toBe('Second')
  expect(nextPending(entries, 'Second')).toBe('First')
  expect(
    nextPending(
      entries.filter((e) => e.item.id === 'First'),
      'First',
    ),
  ).toBe('')
})
