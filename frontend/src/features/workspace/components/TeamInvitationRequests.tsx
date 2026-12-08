import { useState } from 'react'
import type { Paged } from '@/shared/types/common.types'
import { useData } from '@/services/api/resourceApi'
import { useCommand } from '@/shared/hooks/useCommand'
import { ConfirmDialog, FeedbackDialog } from '@/shared/components/Feedback'
import { ErrorNotice, QueryState } from '@/shared/components/ProductUI'

type Recovery = {
  id: string
  email: string
  requestedAt: string
  state: string
}

type Props = { workspaceId: string; compact?: boolean }
type Decision = { request: Recovery; approve: boolean }

export function TeamInvitationRequests({
  workspaceId,
  compact = false,
}: Props) {
  const path = `workspaces/${workspaceId}/team-invitation-recovery`
  const options = { pollingInterval: 15000 }
  const [pagination, setPagination] = useState({ workspaceId, page: 0 })
  const page = pagination.workspaceId === workspaceId ? pagination.page : 0
  const requests = useData<Paged<Recovery>>(
    `${path}?page=${page}&size=25`,
    options,
  )
  const total = requests.data?.page?.totalElements ?? 0
  const command = useCommand()
  const [decision, setDecision] = useState<Decision | null>(null)
  const [message, setMessage] = useState('')

  async function decide() {
    if (!decision) return
    const action = decision.approve ? 'approve' : 'reject'
    const url = `${path}/${decision.request.id}/${action}`
    const result = await command.run<Recovery>(url)
    if (!result) return
    setMessage(
      result.state === 'APPROVED'
        ? 'Invitation request approved. A new link will be delivered if the recipient is not already a member.'
        : 'Invitation request rejected.',
    )
    setDecision(null)
    if (page > 0) setPagination({ workspaceId, page: 0 })
    else void requests.refetch()
  }

  if (
    compact &&
    requests.isSuccess &&
    !requests.isError &&
    !requests.data?.data?.length &&
    page === 0 &&
    !decision &&
    !message
  )
    return null

  return (
    <section
      aria-label="Invitation requests"
      className={
        compact
          ? 'project-invitation-requests'
          : 'mt-4 rounded-lg border border-slate-200 p-4'
      }
    >
      <h3 className="text-sm font-semibold">Invitation requests</h3>
      <QueryState query={requests}>
        {requests.data?.data?.length ? (
          <ul className="mt-2 divide-y divide-slate-200">
            {requests.data.data.map((request) => (
              <li
                key={request.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0">
                  <p className="break-all text-sm font-medium">
                    {request.email}
                  </p>
                  <p className="text-xs text-slate-500">
                    Requested {new Date(request.requestedAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="secondary-button"
                    disabled={command.pending}
                    onClick={() => {
                      command.clear()
                      setDecision({ request, approve: false })
                    }}
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    className="primary-button"
                    disabled={command.pending}
                    onClick={() => {
                      command.clear()
                      setDecision({ request, approve: true })
                    }}
                  >
                    Approve
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-slate-500">
            No pending invitation requests.
          </p>
        )}
        {(total > 25 || page > 0) && (
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              className="secondary-button"
              disabled={page === 0 || requests.isFetching || command.pending}
              onClick={() => setPagination({ workspaceId, page: page - 1 })}
            >
              Previous requests
            </button>
            <button
              type="button"
              className="secondary-button"
              disabled={
                (page + 1) * 25 >= total ||
                requests.isFetching ||
                command.pending
              }
              onClick={() => setPagination({ workspaceId, page: page + 1 })}
            >
              Next requests
            </button>
          </div>
        )}
      </QueryState>
      <ConfirmDialog
        open={!!decision}
        title={
          decision?.approve
            ? 'Approve invitation request?'
            : 'Reject invitation request?'
        }
        description={
          <>
            <p>
              {decision?.approve
                ? 'A new invitation will be issued if needed for'
                : 'Decline the invitation request from'}{' '}
              {decision?.request.email}.
            </p>
            <ErrorNotice error={command.error} />
          </>
        }
        confirmLabel={decision?.approve ? 'Approve' : 'Reject'}
        pending={command.pending}
        onCancel={() => setDecision(null)}
        onConfirm={() => void decide()}
      />
      <FeedbackDialog
        open={!!message}
        title="Success"
        description={message}
        onClose={() => setMessage('')}
      />
    </section>
  )
}
