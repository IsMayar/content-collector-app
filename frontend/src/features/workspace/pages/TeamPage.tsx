import { TeamInvitationRequests } from '@/features/workspace/components/TeamInvitationRequests'
import { BrandAvatar } from '@/features/branding/BrandAvatar'
import {
  brandImageApi,
  memberPhotoPath,
} from '@/features/branding/brandImageApi'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ShieldCheck, Users } from 'lucide-react'

import './TeamPage.css'
import type {
  InviteSummary,
  Member,
} from '@/features/workspace/types/workspace.types'
import { useTeam, useTeamEntitlements } from '@/features/workspace/api/teamApi'
import { teamInvitationSchema } from '@/features/workspace/schemas/teamSchema'
import { ConfirmDialog, Notice } from '@/shared/components/Feedback'
import { Modal } from '@/shared/components/Modal'
import {
  Empty,
  ErrorNotice,
  Field,
  Heading,
  QueryState,
} from '@/shared/components/ProductUI'
import { useCommand } from '@/shared/hooks/useCommand'
import { useWorkspace } from '@/shared/hooks/useWorkspace'
import { z } from 'zod'

export function TeamPage() {
  const { id, owner } = useWorkspace()
  const [pagination, setPagination] = useState({ id, page: 0 })
  const page = pagination.id === id ? pagination.page : 0
  const [invitePagination, setInvitePagination] = useState({ id, page: 0 })
  const invitePage = invitePagination.id === id ? invitePagination.page : 0
  const team = useTeam(id, owner, page, invitePage)
  const workspace = useTeamEntitlements(id, owner)
  const command = useCommand()
  const form = useForm<
    z.input<typeof teamInvitationSchema>,
    unknown,
    z.output<typeof teamInvitationSchema>
  >({
    resolver: zodResolver(teamInvitationSchema),
    defaultValues: { email: '' },
  })
  const [inviteOpen, setInviteOpen] = useState(false)
  const [inviteWarning, setInviteWarning] = useState('')
  const [remove, setRemove] = useState<Member | InviteSummary | null>(null)
  const [message, setMessage] = useState('')
  const [invitationKey, setInvitationKey] = useState(() => crypto.randomUUID())

  // Display only actionable invitations. Consumed/revoked/expired records
  // are not members and must not appear as pending invitations.
  const pending = (team.data?.pendingInvites ?? []).filter(
    (invitation) =>
      invitation.state === 'PENDING' &&
      Date.parse(invitation.expiresAt) > Date.now(),
  )
  const members = team.data?.data ?? []
  const activeMemberCount = members.filter(
    (member) => member.state === 'ACTIVE',
  ).length
  // Use the same server-side counts and admission policy as invitation creation.
  // The displayed list can otherwise disagree with the backend's seat check.
  const seatUsage = team.data?.seatUsage
  const seatsUsed = seatUsage
    ? seatUsage.active + seatUsage.reserved
    : activeMemberCount + pending.length
  const seatLimit = seatUsage
    ? seatUsage.limit
    : workspace.data?.entitlements.seats
  const unlimitedSeats = seatLimit === null
  const atCapacity = typeof seatLimit === 'number' && seatsUsed >= seatLimit
  const pendingTotal =
    team.data?.invitationPage?.totalElements ?? pending.length
  const pendingCountMismatch =
    seatUsage !== undefined && seatUsage.reserved !== pendingTotal
  const inviteTotalPages = Math.ceil(pendingTotal / 25)
  const showInvitePages =
    team.data?.invitationPage && (inviteTotalPages > 1 || invitePage > 0)
  const invitePageLabel = `Invitations: page ${invitePage + 1} of ${Math.max(1, inviteTotalPages)}`
  const planLimitMismatch =
    seatUsage !== undefined &&
    workspace.data !== undefined &&
    seatUsage.limit !== workspace.data.entitlements.seats
  const activeCount = seatUsage?.active ?? activeMemberCount
  const totalMembers = team.data?.page?.totalElements ?? members.length
  const totalPages = Math.ceil(totalMembers / 25)
  const ownerOnlyPlan =
    workspace.data?.entitlements.planKey === 'SOLO' ||
    workspace.data?.entitlements.planKey === 'FREE'

  if (!owner) {
    return (
      <Empty
        title="Owner access required"
        description="Workspace membership is managed by your owner."
      />
    )
  }

  return (
    <div className="team-page">
      <Heading
        title="Team"
        description="Manage workspace members and invitations. Assign project permissions from each project's Access tab."
      >
        <div className="seat-meter">
          <Users size={22} aria-hidden="true" />
          <div>
            <strong>
              {unlimitedSeats
                ? seatsUsed
                : `${seatsUsed} of ${seatLimit ?? '—'}`}
            </strong>{' '}
            seats used
            {unlimitedSeats ? (
              <p className="text-xs text-slate-500">Unlimited seats</p>
            ) : (
              typeof seatLimit === 'number' &&
              seatLimit > 0 && (
                <progress
                  aria-label="Workspace seats"
                  value={Math.min(seatsUsed, seatLimit)}
                  max={seatLimit}
                />
              )
            )}
          </div>
          <button
            type="button"
            className="primary-button"
            disabled={command.pending || atCapacity}
            onClick={() => {
              setInviteWarning('')
              command.clear()
              setInvitationKey(crypto.randomUUID())
              setInviteOpen(true)
            }}
          >
            Invite member ＋
          </button>
        </div>
      </Heading>

      {ownerOnlyPlan && seatsUsed > 1 && (
        <p className="!m-0 text-sm text-slate-600">
          Teammate access is paused on this plan. Previous contributions are
          preserved. Remove excess seats or upgrade to Agency.
        </p>
      )}
      {pendingCountMismatch && (
        <p role="alert" className="!m-0 text-sm text-amber-800">
          The server counts {seatUsage?.reserved} reserved invitation seats, but
          the invitation list reports {pendingTotal}. Refresh this page; if the
          counts still differ, restart the local backend so the invitation list
          and seat check use the same code.
        </p>
      )}
      {planLimitMismatch && (
        <p role="alert" className="!m-0 text-sm text-amber-800">
          The Team API reports {seatUsage?.limit ?? 'unlimited'} seats, while
          workspace billing reports{' '}
          {workspace.data?.entitlements.seats ?? 'unlimited'}. Refresh the
          workspace and restart the backend if this discrepancy persists.
        </p>
      )}
      {atCapacity && (
        <p className="!m-0 text-sm text-slate-600">
          All workspace seats are reserved or occupied. Remove a pending
          invitation or deactivate a member to free a seat.
        </p>
      )}

      <QueryState query={team}>
        <section
          aria-label="Team members and pending invitations"
          className="min-w-0"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="!m-0 !text-base !font-semibold text-[#0A1A2F]">
              Members
            </h2>
            <span className="text-xs text-slate-500">
              {activeCount} active · {pendingTotal} pending
            </span>
          </div>
          <div className="reference-table-wrap overflow-x-auto">
            <table className="reference-table team-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {members.map((member) => (
                  <tr key={member.id}>
                    <td data-label="Name">
                      <div className="person-cell">
                        <TeamMemberAvatar workspace={id} member={member} />
                        <strong>{member.user.displayName}</strong>
                      </div>
                    </td>
                    <td data-label="Email">{member.user.email}</td>
                    <td data-label="Role">
                      {member.role === 'OWNER' ? 'Owner' : 'Member'}
                    </td>
                    <td data-label="Status">
                      <span
                        className={`inline-flex rounded-md px-2.5 py-1 text-xs font-semibold ${
                          member.state === 'ACTIVE'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {member.state === 'ACTIVE'
                          ? ownerOnlyPlan && member.role !== 'OWNER'
                            ? 'Paused by plan'
                            : 'Active'
                          : 'Disabled'}
                      </span>
                    </td>
                    <td data-label="Actions">
                      {member.role === 'OWNER' ? (
                        <span className="text-xs text-slate-500">
                          Workspace owner
                        </span>
                      ) : (
                        <button
                          type="button"
                          className={
                            member.state === 'ACTIVE'
                              ? 'danger-link !text-xs'
                              : 'secondary-button !text-xs'
                          }
                          disabled={
                            command.pending ||
                            (member.state !== 'ACTIVE' && atCapacity)
                          }
                          onClick={async () => {
                            if (member.state === 'ACTIVE') {
                              setRemove(member)
                            } else if (
                              await command.run(
                                `workspaces/${id}/members/${member.id}`,
                                { state: 'ACTIVE' },
                                'PATCH',
                              )
                            ) {
                              setMessage('Membership restored.')
                            }
                          }}
                        >
                          {member.state === 'ACTIVE'
                            ? 'Remove access'
                            : 'Restore'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}

                {pending.map((invitation) => (
                  <tr key={`invite-${invitation.id}`}>
                    <td data-label="Name">
                      <strong className="text-sm text-slate-700">
                        Invited teammate
                      </strong>
                    </td>
                    <td data-label="Email">{invitation.email}</td>
                    <td data-label="Role">Member</td>
                    <td data-label="Status">
                      <span className="inline-flex rounded-md bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
                        Pending
                      </span>
                      <span className="mt-1 block text-[11px] text-slate-500">
                        Expires{' '}
                        {new Date(invitation.expiresAt).toLocaleDateString()}
                      </span>
                    </td>
                    <td data-label="Actions">
                      <button
                        type="button"
                        className="danger-link !text-xs"
                        disabled={command.pending}
                        onClick={() => setRemove(invitation)}
                      >
                        Revoke invitation
                      </button>
                    </td>
                  </tr>
                ))}
                {members.length === 0 && pending.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-5 text-sm text-slate-500"
                    >
                      No team members or pending invitations.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {team.data?.page && totalPages > 1 && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-slate-500">
                Page {page + 1} of {totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="secondary-button"
                  disabled={page === 0 || team.isFetching}
                  onClick={() => setPagination({ id, page: page - 1 })}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  disabled={team.isFetching || page + 1 >= totalPages}
                  onClick={() => setPagination({ id, page: page + 1 })}
                >
                  Next
                </button>
              </div>
            </div>
          )}
          {showInvitePages && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-slate-500">{invitePageLabel}</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="secondary-button"
                  disabled={invitePage === 0 || team.isFetching}
                  onClick={() =>
                    setInvitePagination({ id, page: invitePage - 1 })
                  }
                >
                  Previous invitations
                </button>
                <button
                  type="button"
                  className="secondary-button"
                  disabled={
                    team.isFetching || invitePage + 1 >= inviteTotalPages
                  }
                  onClick={() =>
                    setInvitePagination({ id, page: invitePage + 1 })
                  }
                >
                  Next invitations
                </button>
              </div>
            </div>
          )}
          <p className="mt-3 text-xs leading-5 text-slate-500">
            {unlimitedSeats
              ? 'Agency includes unlimited team seats. Pending invitations are tracked until accepted, revoked or expired.'
              : 'Pending invitations reserve seats until accepted, revoked or expired.'}{' '}
            Client contacts do not occupy team seats.
          </p>
        </section>
      </QueryState>

      <TeamInvitationRequests workspaceId={id} />

      {!inviteOpen && !remove && <ErrorNotice error={command.error} />}
      {message && <Notice tone="success">{message}</Notice>}

      {inviteOpen && (
        <Modal
          title="Invite team member"
          className="team-invite-dialog"
          pending={command.pending}
          onClose={() => setInviteOpen(false)}
        >
          <p className="text-sm text-slate-600">
            Invite a teammate, then assign project access from the project's
            Access tab.
          </p>
          <form
            className="stack-form team-invitation-form"
            onSubmit={form.handleSubmit(async (values) => {
              // The server preserves pending invitations to prevent duplicate
              // capability emails. Show the existing invitation instead of
              // submitting a guaranteed-to-fail duplicate request.
              if (
                pending.some(
                  (entry) => entry.email.toLowerCase() === values.email,
                )
              ) {
                setInviteWarning(
                  'An invitation for this email is already pending. Close this form and revoke the existing invitation in Team before sending a replacement.',
                )
                return
              }
              setInviteWarning('')
              const result = await command.run(
                `workspaces/${id}/members`,
                values,
                'POST',
                { 'Idempotency-Key': invitationKey },
              )
              if (result) {
                setInviteOpen(false)
                form.reset()
                setInvitationKey(crypto.randomUUID())
                setInvitePagination({ id, page: 0 })
                setMessage('Invitation created. Email delivery is queued.')
              }
            })}
          >
            <Field label="Teammate email">
              <input
                {...form.register('email', {
                  onChange: () => {
                    setInvitationKey(crypto.randomUUID())
                    setInviteWarning('')
                  },
                })}
                type="email"
                required
                placeholder="teammate@example.com"
              />
            </Field>
            <div className="flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
              <ShieldCheck size={17} className="shrink-0 text-blue-600" />
              {unlimitedSeats
                ? 'Invite as many teammates as you need. Invitations expire in seven days.'
                : 'Invitations reserve one seat and expire in seven days.'}
            </div>
            <ErrorNotice error={form.formState.errors.email?.message} />
            <ErrorNotice error={inviteWarning || command.error} />
            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setInviteOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="primary-button"
                disabled={command.pending || atCapacity}
              >
                Send invitation
              </button>
            </div>
          </form>
        </Modal>
      )}

      <ConfirmDialog
        open={!!remove}
        title={
          remove && 'user' in remove
            ? 'Remove team member?'
            : 'Revoke invitation?'
        }
        description={
          <>
            <p>
              {remove && 'user' in remove
                ? 'This member will lose access to the workspace and its projects. Their previous contributions remain in history.'
                : 'This invitation will be revoked and can no longer be accepted.'}
            </p>
            <ErrorNotice error={command.error} />
          </>
        }
        confirmLabel={
          remove && 'user' in remove ? 'Remove access' : 'Revoke invitation'
        }
        pending={command.pending}
        onCancel={() => setRemove(null)}
        onConfirm={() =>
          void (async () => {
            if (
              remove &&
              (await command.run(
                `workspaces/${id}/${'user' in remove ? 'members' : 'member-invitations'}/${remove.id}`,
                undefined,
                'DELETE',
              ))
            ) {
              if (!('user' in remove)) setInvitePagination({ id, page: 0 })
              setMessage('Access updated.')
              setRemove(null)
            }
          })()
        }
      />
    </div>
  )
}

function TeamMemberAvatar({
  workspace,
  member,
}: {
  workspace: string
  member: Member
}) {
  const photo = brandImageApi.useReadBrandImageQuery(
    memberPhotoPath(workspace, member.id),
    { skip: member.state !== 'ACTIVE' },
  )
  return (
    <BrandAvatar
      name={member.user.displayName}
      image={photo.currentData?.image}
      className="h-9 w-9 text-xs"
    />
  )
}
