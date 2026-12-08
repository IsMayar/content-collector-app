import { z } from 'zod'
import { page } from '@/shared/types/paginationSchema'

export const teamInvitationSchema = z.object({
  email: z
    .string()
    .trim()
    .max(254)
    .email('Enter a valid teammate email.')
    .transform((value) => value.toLowerCase()),
})

export const memberSchema = z.object({
  id: z.string().uuid(),
  user: z.looseObject({
    id: z.string().uuid(),
    displayName: z.string(),
    email: z.string(),
    verified: z.boolean(),
  }),
  role: z.enum(['OWNER', 'MEMBER']),
  state: z.enum(['ACTIVE', 'DISABLED']),
})
export const eligibleMembersSchema = z.object({
  data: z.array(memberSchema),
  page,
})

export const teamSchema = z.object({
  data: z.array(memberSchema),
  page: page.optional(),
  invitationPage: page.optional(),
  seatUsage: z
    .object({
      limit: z.number().int().nonnegative().nullable(),
      active: z.number().int().nonnegative(),
      reserved: z.number().int().nonnegative(),
    })
    .optional(),
  pendingInvites: z.array(
    z.object({
      id: z.string().uuid(),
      email: z.string(),
      expiresAt: z.string(),
      state: z.enum(['PENDING', 'CONSUMED', 'REVOKED', 'EXPIRED']),
    }),
  ),
})
