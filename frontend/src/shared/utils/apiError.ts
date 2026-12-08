import type { Problem } from '@/shared/types/common.types'
import { z } from 'zod'

const problemSchema = z.object({
  type: z.string().optional(),
  title: z.string().optional(),
  status: z.number().int().min(400).max(599).optional(),
  code: z.string().optional(),
  detail: z.string().optional(),
  traceId: z.string().optional(),
  currentVersion: z.number().int().nonnegative().optional(),
  errors: z
    .array(z.object({ fieldPath: z.string(), message: z.string() }))
    .optional(),
})
export function apiProblem(error: unknown): Partial<Problem> {
  if (typeof error !== 'object' || !error) return {}
  const status =
    'status' in error && typeof error.status === 'number'
      ? error.status
      : undefined
  const parsed = problemSchema.safeParse(
    'data' in error ? error.data : undefined,
  )
  // HTTP status is authoritative; never pass unchecked server fields to forms.
  return {
    ...(parsed.success ? parsed.data : {}),
    ...(status ? { status } : {}),
  }
}
export function errorMessage(error: unknown): string {
  const problem = apiProblem(error)
  if (typeof error === 'object' && error && 'status' in error) {
    if (error.status === 'TIMEOUT_ERROR')
      return 'The request took too long. Check the current state before retrying.'
    if (error.status === 'FETCH_ERROR')
      return 'Could not reach the service. Check your connection and try again.'
    if (error.status === 'PARSING_ERROR')
      return 'The service returned an unexpected response. Refresh the page and check the current state.'
  }
  if (problem.code === 'ASSET_IN_USE')
    return 'This file is used by a saved answer or retained submission. Unselect and save the draft first; submitted files are retained.'
  if (
    problem.code === 'CURRENT_PASSWORD_INVALID' ||
    problem.code === 'REAUTHENTICATION_FAILED'
  )
    return 'The current password is incorrect. Try again.'
  if (problem.code === 'CONFIRMATION_REQUIRED')
    return 'Type the exact workspace name to confirm your deletion request.'
  if (problem.code === 'BILLING_CANCELLATION_REQUIRED')
    return 'End the paid subscription and resolve pending billing operations before requesting workspace deletion.'
  if (problem.code === 'INVITATION_DELIVERY_UNAVAILABLE')
    return 'Invitation emails are temporarily unavailable. Contact your agency for a new link.'
  if (problem.code === 'CLIENT_ACCESS_UNAVAILABLE')
    return 'Your project link or session has expired, or access was revoked. Request a fresh link from your agency.'
  if (problem.code === 'INVALID_CREDENTIALS')
    return 'Email or password is incorrect. Please try again.'
  if (problem.code === 'EMAIL_NOT_VERIFIED')
    return 'Open the verification link from your email before signing in.'
  if (problem.code === 'INVITATION_PENDING')
    return 'An invitation for this email is already pending. Close this form and revoke the existing invitation in Team before sending a replacement.'
  if (problem.code === 'MEMBER_EXISTS')
    return 'This email already belongs to an active team member. Manage their access in Team instead.'
  if (problem.code === 'SEAT_LIMIT')
    return 'No team seats are available. Remove a member or revoke a pending invitation before inviting someone new.'
  if (problem.code === 'IDEMPOTENCY_KEY_REUSED')
    return 'This request was already used for different details. Close and reopen the form to start a new request.'
  if (problem.code === 'INVITATION_EMAIL_MISMATCH')
    return 'This invitation belongs to another email address. Sign out from your workspace, then sign in with the invited address.'
  if (
    problem.code === 'EXPORT_UNAVAILABLE' ||
    problem.code === 'EXPORT_ASSET_UNAVAILABLE'
  )
    return 'Export storage or processing is unavailable. Try again when the export worker and approved files are ready.'
  if (problem.code === 'STORAGE_UNAVAILABLE')
    return 'Private file storage is unavailable. Try again after storage is configured and the scanner is ready.'
  if (problem.status === 401) return 'Your session has ended. Sign in again.'
  if (problem.status === 404)
    return 'This resource is unavailable or you no longer have access.'
  if (problem.code === 'EMAIL_BUDGET_REACHED')
    return 'This workspace has reached its daily email safety limit. Try again tomorrow (UTC). Existing contacts and invitations are preserved.'
  if (problem.status === 429)
    return 'Too many attempts. Please wait before trying again.'
  if (problem.code === 'WORKSPACE_ACCESS_EXPIRED')
    return 'Workspace access is unavailable. The subscription period may not have started, or the read-only access window has ended. Review billing or contact support.'
  if (problem.code === 'PLAN_FEATURE_UNAVAILABLE')
    return 'This feature is not included in the current subscription. Review the plan or contact the workspace owner.'
  if (problem.status === 403) return 'You do not have permission to do that.'
  if (problem.code === 'PROJECT_VERSION_CONFLICT')
    return 'This project changed. Refresh its current state before retrying.'
  if (problem.code === 'PUBLICATION_VALIDATION_FAILED')
    return 'Add enabled content requests, an active client contact and a due date before publishing.'
  if (problem.code === 'PROJECT_INCOMPLETE')
    return 'Approve every visible required item before completing the project.'
  if (problem.code === 'DRAFT_REVALIDATION_FAILED')
    return 'Saved answers do not fit these field settings. Keep the answers and choose compatible settings or correct the draft first.'
  if (
    problem.code === 'INVALID_PROJECT_TRANSITION' ||
    problem.code === 'READ_ONLY'
  )
    return 'This action is unavailable in the current project state. Refresh the project before continuing.'
  if (problem.code === 'ITEM_VERSION_CONFLICT')
    return 'This submission changed or was already reviewed. Refresh the current revision before deciding.'
  if (problem.code === 'REVIEW_FORBIDDEN')
    return 'Review permission is unavailable. Contact your workspace owner.'
  if (problem.code === 'STRUCTURE_CONFLICT')
    return 'The project structure changed. Refresh the latest version, review your changes, and retry.'
  if (problem.code === 'REOPEN_REQUIRED')
    return 'This item contains collected work. Reopen it through the review workflow before changing its structure.'
  if (problem.status === 422 && problem.code === 'VALIDATION_FAILED')
    return 'This structure change is invalid. Check the field configuration and visibility dependencies.'
  if (problem.status === 409)
    return 'The current state changed. Refresh and review your changes before retrying.'
  if (problem.status === 400 || problem.status === 422)
    return 'Check the information you entered and try again.'
  if (problem.status && problem.status >= 500)
    return 'The service is temporarily unavailable. Try again later.'
  return 'We could not complete that request. Check your connection and try again.'
}
