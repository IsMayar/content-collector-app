import { authApi } from '@/features/auth/api/authApi'
import { identityReceived } from '@/features/auth/store/authSlice'
import type { Member } from '@/features/workspace/types/workspace.types'
import { useData } from '@/services/api/resourceApi'
import { Modal } from '@/shared/components/Modal'
import { ConfirmDialog } from '@/shared/components/Feedback'
import { ErrorNotice } from '@/shared/components/ProductUI'
import { useAppDispatch } from '@/shared/hooks/useAppStore'
import { useCommand } from '@/shared/hooks/useCommand'
import { useWorkspace } from '@/shared/hooks/useWorkspace'
import { useState } from 'react'

const fieldClass =
  'mt-1.5 block h-10 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15'

export function OwnershipPanel() {
  const { id, user } = useWorkspace()
  const q = useData<{ data: Member[] }>(`workspaces/${id}/members`)
  const command = useCommand()
  const dispatch = useAppDispatch()

  const [requestKey] = useState(() => crypto.randomUUID())
  const [member, setMember] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [open, setOpen] = useState(false)

  const currentOwner = q.data?.data.find((m) => m.role === 'OWNER')

  const activeMembers =
    q.data?.data.filter((m) => m.role === 'MEMBER' && m.state === 'ACTIVE') ??
    []

  return (
    <section aria-label="Workspace ownership" className="min-w-0">
      <div className="settings-row">
        <div className="settings-row-copy">
          <p className="text-xs text-slate-500">Current owner</p>
          <p className="text-sm font-semibold">
            {currentOwner?.user.displayName || user?.displayName}
          </p>
          <p className="break-all text-xs text-slate-500">
            {currentOwner?.user.email || user?.email}
          </p>
          {!q.isLoading && !q.isError && !activeMembers.length && (
            <p className="mt-1 text-xs text-slate-500">
              Add an active team member before transferring ownership.
            </p>
          )}
          {q.isError && (
            <p className="mt-1 text-xs text-red-700">
              Could not load eligible members.
              <button
                type="button"
                className="text-link"
                onClick={() => void q.refetch()}
              >
                Retry
              </button>
            </p>
          )}
        </div>
        <button
          type="button"
          className="secondary-button"
          disabled={q.isLoading || q.isError || !activeMembers.length}
          onClick={() => setOpen(true)}
        >
          Transfer ownership
        </button>
      </div>
      {open && (
        <Modal
          title="Transfer workspace ownership"
          className="settings-form-dialog"
          pending={command.pending}
          onClose={() => {
            setOpen(false)
            setMember('')
            setPassword('')
            command.clear()
          }}
        >
          <form
            className="settings-ownership-form"
            onSubmit={(event) => {
              event.preventDefault()
              if (member && password) setConfirm(true)
            }}
          >
            <label className="settings-ownership-field text-sm font-medium text-slate-800">
              New owner
              <select
                required
                value={member}
                onChange={(event) => setMember(event.target.value)}
                className={fieldClass}
              >
                <option value="">Choose an active member</option>

                {activeMembers.map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {candidate.user.displayName} ({candidate.user.email})
                  </option>
                ))}
              </select>
            </label>

            <label className="settings-ownership-field text-sm font-medium text-slate-800">
              Confirm your password
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={fieldClass}
              />
            </label>

            <p className="settings-ownership-note text-xs leading-5 text-slate-500">
              The new owner will manage members, client access, projects, and
              settings. You will become a workspace member after the transfer.
            </p>

            <div className="settings-ownership-feedback">
              <ErrorNotice error={command.error} />
            </div>

            <div className="settings-ownership-actions">
              <button
                type="submit"
                disabled={command.pending || !member || !password}
                className="settings-danger-button"
              >
                Transfer workspace ownership
              </button>
            </div>
          </form>
        </Modal>
      )}

      <ConfirmDialog
        danger
        open={confirm}
        title="Transfer workspace ownership?"
        description={
          <>
            <p>
              You will become a member and lose owner-only access. The selected
              member will become the workspace owner.
            </p>
            <ErrorNotice error={command.error} />
          </>
        }
        confirmLabel="Transfer ownership"
        pending={command.pending}
        onCancel={() => setConfirm(false)}
        onConfirm={() =>
          void (async () => {
            if (
              await command.run(
                `workspaces/${id}/ownership-transfer`,
                {
                  targetMemberId: member,
                  currentPassword: password,
                },
                'POST',
                { 'Idempotency-Key': requestKey },
              )
            ) {
              setPassword('')
              setConfirm(false)
              setOpen(false)
              setMember('')

              const result = await dispatch(
                authApi.endpoints.me.initiate(undefined, {
                  forceRefetch: true,
                  subscribe: false,
                }),
              ).unwrap()

              dispatch(identityReceived(result))
            }
          })()
        }
      />
    </section>
  )
}
