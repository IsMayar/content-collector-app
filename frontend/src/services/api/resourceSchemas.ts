import { aiJobSchema } from '@/features/ai/schemas/aiSchema'
import { exportSummarySchema } from '@/features/exports/schemas/exportSchema'
import {
  reviewDecisionSchema,
  commentSchema,
  clientCommentSchema,
} from '@/features/review/schemas/reviewSchema'
import {
  submissionSummarySchema,
  submissionRevisionSchema,
} from '@/features/client/schemas/submissionSchema'
import { collectionSchema } from '@/features/client/schemas/collectionSchema'
import { portalFoundationSchema } from '@/features/client/schemas/portalSchema'
import {
  eligibleMembersSchema,
  teamSchema,
} from '@/features/workspace/schemas/teamSchema'
import {
  assignmentCandidatesSchema,
  assignmentsSchema,
} from '@/features/projects/schemas/assignmentSchema'
import { previewSchema } from '@/features/projects/schemas/previewSchema'
import {
  customerSchema,
  projectContactSchema,
} from '@/features/clients/schemas/clientSchema'
import { answer } from '@/features/client/schemas/answerSchema'
import { progress, project } from '@/features/projects/schemas/projectSchema'
import {
  definition,
  item,
  section,
} from '@/features/structure-editor/schemas/structureSchema'
import { object } from '@/shared/types/jsonSchema'
import { page } from '@/shared/types/paginationSchema'
import { z } from 'zod'
export function validateProductRead(path: string, data: unknown) {
  const route = path.split('?')[0]
  const params = new URLSearchParams(path.split('?')[1])
  let schema: z.ZodType = object
  if (/^workspaces\/[^/]+\/templates\/[^/]+\/draft$/.test(route))
    schema = z.object({ version: z.number().int().nonnegative(), definition })
  else if (/^client\/projects\/[^/]+\/ai-drafts\/[^/]+$/.test(route))
    schema = z.object({ job: aiJobSchema })
  else if (/^workspaces\/[^/]+\/projects\/[^/]+\/exports$/.test(route))
    schema = z.object({ data: z.array(exportSummarySchema) })
  else if (/^workspaces\/[^/]+\/projects\/[^/]+\/exports\/[^/]+$/.test(route))
    schema = z.object({ export: exportSummarySchema })
  else if (/^workspaces\/[^/]+\/team-invitation-recovery$/.test(route))
    schema = z.object({
      data: z.array(
        z.object({
          id: z.string().uuid(),
          email: z.string(),
          state: z.literal('PENDING'),
          requestedAt: z.string(),
          workspaceId: z.string().uuid(),
        }),
      ),
      page: page.optional(),
    })
  else if (/^workspaces\/[^/]+\/members$/.test(route))
    schema = params.has('eligiblePage') ? eligibleMembersSchema : teamSchema
  else if (/^workspaces\/[^/]+\/projects\/[^/]+\/assignments$/.test(route))
    schema = params.has('candidatePage')
      ? assignmentCandidatesSchema
      : assignmentsSchema
  else if (/^workspaces\/[^/]+\/projects$/.test(route))
    schema = z.object({ data: z.array(project), page })
  else if (/^workspaces\/[^/]+\/projects\/[^/]+\/assets$/.test(route))
    schema = z.object({
      data: z.array(
        z.object({
          asset: z.object({
            id: z.string().uuid(),
            itemId: z.string().uuid(),
            originalName: z.string(),
            contentType: z.string().nullable(),
            state: z.enum([
              'RESERVED',
              'UPLOADED',
              'PROCESSING',
              'READY',
              'REJECTED',
              'FAILED',
              'DELETED',
            ]),
            sourceBytes: z.number().nonnegative(),
            retainedBytes: z.number().nonnegative(),
            keepOriginal: z.boolean(),
            availableVariants: z.array(
              z.enum(['ORIGINAL', 'WORKING', 'THUMBNAIL']),
            ),
            rejectionCode: z.string().nullable(),
          }),
          itemLabel: z.string(),
          canRemove: z.boolean(),
        }),
      ),
      page,
    })
  else if (/^workspaces\/[^/]+\/projects\/[^/]+$/.test(route))
    schema = z.looseObject({
      project: project.extend({
        version: z.number().int().positive(),
        structureVersion: z.number().int().positive(),
        permissions: z.object({
          canEditStructure: z.boolean(),
          canReview: z.boolean(),
          canExport: z.boolean(),
          canManageAccess: z.boolean(),
        }),
      }),
      progress,
      structure: z.array(section),
    })
  else if (
    route.endsWith('/checklist') &&
    typeof data === 'object' &&
    data !== null &&
    'capabilities' in data
  )
    schema = 'collection' in data ? collectionSchema : portalFoundationSchema
  else if (route.endsWith('/checklist'))
    schema = z.looseObject({
      project: z.looseObject({
        id: z.string(),
        title: z.string(),
        state: z.string(),
        structureVersion: z.number().int().positive(),
        agencyDisplayName: z.string(),
      }),
      progress,
      sections: z.array(
        section.extend({
          items: z.array(
            item.extend({
              answer,
              assets: z.array(object),
              comments: z.array(object),
              canEdit: z.boolean(),
            }),
          ),
        }),
      ),
    })
  else if (route.endsWith('/templates'))
    schema = z.object({
      data: z.array(
        z.looseObject({
          id: z.string(),
          versionId: z.string(),
          title: z.string(),
          projectType: z.string(),
          isBuiltin: z.boolean(),
          version: z.number().int().positive(),
        }),
      ),
    })
  else if (route.includes('/template-versions/'))
    schema = z.object({
      definition: z.looseObject({
        schemaVersion: z.literal(1),
        title: z.string(),
        sections: z.array(
          z.looseObject({
            key: z.string(),
            title: z.string(),
            items: z.array(definition),
          }),
        ),
      }),
    })
  if (/^workspaces\/[^/]+\/clients(?:\?.*)?$/.test(path))
    schema = z.object({ data: z.array(customerSchema), page })
  if (/^workspaces\/[^/]+\/projects\/[^/]+\/contacts$/.test(route))
    schema = z.object({
      data: z.array(projectContactSchema),
      page: page.optional(),
    })
  if (/\/items\/[^/]+\/revisions$/.test(route))
    schema = z.object({ data: z.array(submissionSummarySchema) })
  if (/\/items\/[^/]+\/revisions\/[^/]+$/.test(route))
    schema = z.object({
      revision: submissionRevisionSchema,
      decisions: z.array(reviewDecisionSchema).optional().default([]),
    })
  if (route.endsWith('/comments'))
    schema = z.object({
      data: z.array(
        route.startsWith('client/') ? clientCommentSchema : commentSchema,
      ),
    })
  if (route.endsWith('/client-preview')) schema = previewSchema
  if (route.endsWith('/reminder-policy'))
    schema = z.object({
      policy: z.object({
        version: z.number().int().positive(),
        enabled: z.boolean(),
        paused: z.boolean(),
        timezone: z.string(),
        rules: z
          .array(
            z.object({
              id: z.string(),
              channel: z.enum(['EMAIL', 'SMS']),
              daysRelativeToDueDate: z.number().int().min(-30).max(90),
              localTime: z.string(),
              weekdaysOnly: z.boolean(),
            }),
          )
          .max(5),
      }),
    })
  if (route.endsWith('/deliveries'))
    schema = z.looseObject({
      data: z.array(
        z.object({
          id: z.string(),
          channel: z.enum(['EMAIL', 'SMS']),
          dueAt: z.string(),
          state: z.enum([
            'QUEUED',
            'SENDING',
            'ACCEPTED',
            'DELIVERED',
            'BOUNCED',
            'SUPPRESSED',
            'FAILED',
            'UNKNOWN',
            'CANCELLED',
          ]),
          failureCode: z.string().nullable(),
        }),
      ),
    })
  if (route.endsWith('/notification-preferences'))
    schema = z.looseObject({
      emailEnabled: z.boolean(),
      timezone: z.string().nullable(),
      smsStatus: z.string(),
    })
  return schema.safeParse(data)
}
