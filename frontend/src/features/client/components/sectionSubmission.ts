import { z } from 'zod'

export function isDelivered(state: string) {
  return state === 'SUBMITTED' || state === 'APPROVED'
}

export function hasSectionContent(value: unknown): boolean {
  if (value === null || value === undefined) return false
  if (typeof value === 'string') return value.trim().length > 0
  if (typeof value === 'number') return Number.isFinite(value)
  if (Array.isArray(value)) return value.some(hasSectionContent)
  if (typeof value === 'object')
    return Object.entries(value).some(
      ([key, entry]) => key !== 'rowId' && hasSectionContent(entry),
    )
  return false
}

const resultSchema = z.object({
  revisionId: z.string().uuid(),
  revisionNo: z.number().int().positive(),
  itemVersion: z.number().int().positive(),
  state: z.literal('SUBMITTED'),
})

export function verifiedSubmission(value: unknown) {
  return resultSchema.safeParse(value).success
}
