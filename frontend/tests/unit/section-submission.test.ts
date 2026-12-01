import { expect, it } from 'vitest'
import {
  hasSectionContent,
  isDelivered,
  verifiedSubmission,
} from '@/features/client/components/sectionSubmission'

it('does not count empty repeater rows or blank fields as content', () => {
  expect(
    hasSectionContent({ rows: [{ rowId: 'example', values: { name: ' ' } }] }),
  ).toBe(false)
  expect(hasSectionContent({ text: '' })).toBe(false)
  expect(hasSectionContent({ assetIds: [] })).toBe(false)
  expect(
    hasSectionContent({ rows: [{ rowId: 'example', values: { price: 0 } }] }),
  ).toBe(true)
  expect(hasSectionContent({ text: 'Hello' })).toBe(true)
})

it('distinguishes delivered answers and rejects unverified submissions', () => {
  expect(isDelivered('SUBMITTED')).toBe(true)
  expect(isDelivered('APPROVED')).toBe(true)
  expect(isDelivered('CHANGES_REQUESTED')).toBe(false)
  expect(verifiedSubmission({ state: 'SUBMITTED' })).toBe(false)
  expect(
    verifiedSubmission({
      state: 'SUBMITTED',
      revisionId: '77777777-7777-4777-8777-777777777777',
      revisionNo: 1,
      itemVersion: 2,
    }),
  ).toBe(true)
})
