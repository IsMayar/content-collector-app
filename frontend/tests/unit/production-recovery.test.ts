import { expect, it } from 'vitest'
import { errorMessage } from '@/shared/utils/apiError'

it('provides safe actionable transport failures without echoing server payloads', () => {
  expect(
    errorMessage({ status: 'TIMEOUT_ERROR', error: 'private fixture' }),
  ).toContain('Check the current state')
  expect(
    errorMessage({ status: 'FETCH_ERROR', error: 'private fixture' }),
  ).toContain('Check your connection')
  expect(
    errorMessage({ status: 'PARSING_ERROR', data: 'private fixture' }),
  ).toContain('unexpected response')
  expect(
    errorMessage({ status: 'PARSING_ERROR', data: 'private fixture' }),
  ).not.toContain('private fixture')
})
