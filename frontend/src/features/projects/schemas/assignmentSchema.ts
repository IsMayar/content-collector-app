import { z } from 'zod'
import { memberSchema } from '@/features/workspace/schemas/teamSchema'
import { page } from '@/shared/types/paginationSchema'

export const assignmentSchema = z.object({
  canReview: z.boolean(),
  canExport: z.boolean(),
})

export const assignmentsSchema = z.object({
  data: z.array(assignmentSchema.extend({ memberId: z.string().uuid() })),
})

export const assignmentCandidatesSchema = z.object({
  data: z.array(
    z.object({
      member: memberSchema,
      assignment: assignmentSchema
        .extend({ memberId: z.string().uuid() })
        .nullable(),
    }),
  ),
  page,
  eligibleCount: z.number().int().nonnegative(),
  assignedCount: z.number().int().nonnegative(),
})
