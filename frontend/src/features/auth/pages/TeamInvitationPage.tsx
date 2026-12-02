import { InvitationLogo } from '@/features/branding/InvitationLogo'
import { authApi } from '@/features/auth/api/authApi'
import { AuthCard, AuthHeading } from '@/features/auth/components/AuthCard'
import { tokenField } from '@/features/auth/components/authFields'
import { AuthForm } from '@/features/auth/components/AuthForm'
import { tokenInputSchema } from '@/features/auth/schemas/accountSchemas'
import { identityReceived } from '@/features/auth/store/authSlice'
import {
  selectWorkspace,
  clearPrivateCaches,
} from '@/features/auth/store/session'
import { captureToken, tokenVault } from '@/features/auth/utils/actionToken'
import { Notice, FeedbackDialog } from '@/shared/components/Feedback'
import { useAppDispatch, useAppSelector } from '@/shared/hooks/useAppStore'
import { useState } from 'react'
import { Link } from 'react-router'

const actionClass = 'team-invitation-primary mt-4'

export function TeamInvitationPage() {
  const [initialToken] = useState(() => captureToken('invitation'))
  const [idempotencyKey] = useState(() => crypto.randomUUID())
  const auth = useAppSelector((s) => s.auth)
  const dispatch = useAppDispatch()
  const [accept, result] = authApi.useAcceptInvitationMutation()
  const [complete, setComplete] = useState('')
  const [recover] = authApi.useRequestInvitationRecoveryMutation()
  const [recoveryState, setRecoveryState] = useState('')
  const [requestNotice, setRequestNotice] = useState(false)

  async function openWorkspace(workspaceId: string) {
    tokenVault.delete('invitation')
    result.reset()
    dispatch(clearPrivateCaches())
    const me = await dispatch(
      authApi.endpoints.me.initiate(undefined, {
        forceRefetch: true,
        subscribe: false,
      }),
    ).unwrap()
    dispatch(identityReceived(me))
    dispatch(selectWorkspace(workspaceId))
    setComplete(workspaceId)
  }

  return (
    <AuthCard>
      {!complete && <InvitationLogo token={initialToken} team />}
      <AuthHeading
        title="Join your team"
        description={
          complete
            ? 'You can now open your workspace.'
            : 'Use the verified account that matches your invitation email.'
        }
      />
      {complete ? (
        <>
          <Notice tone="success">Your team invitation was accepted.</Notice>
          <Link className={actionClass} to={`/app/w/${complete}/overview`}>
            Open workspace
          </Link>
        </>
      ) : auth.status !== 'authenticated' ? (
        <>
          <p className="text-sm leading-5 text-slate-600">
            Your invitation will remain available in this tab.
          </p>
          <Link className={actionClass} to="/sign-in?returnTo=%2Fteam-invite">
            Sign in to accept
          </Link>
          <p className="mt-3 text-sm text-slate-600">
            New here?{' '}
            <Link to="/sign-up" className="font-medium text-blue-700">
              Create an account
            </Link>
            , verify your email, then return to this invitation in this tab.
          </p>
        </>
      ) : !auth.user?.verified ? (
        <>
          <Notice tone="warning">
            Verify your email before accepting this invitation.
          </Notice>
          <Link className={actionClass} to="/verify-email">
            Verify email
          </Link>
        </>
      ) : (
        <>
          <p className="team-invitation-account mb-4">
            Signed in as{' '}
            <span className="font-medium text-slate-900">
              {auth.user.email}
            </span>
          </p>
          <p className="mb-3 text-xs text-slate-500">
            Expired or used link? Request a new invitation or reopen your
            existing workspace.
          </p>
          {recoveryState === 'PENDING' && (
            <Notice tone="success">
              Your request is awaiting owner approval.
            </Notice>
          )}
          {recoveryState === 'APPROVED' && (
            <Notice tone="success">
              Your request was approved. Check your email for the new
              invitation or open your workspace if already active.
            </Notice>
          )}
          {recoveryState === 'REJECTED' && (
            <Notice tone="warning">
              The workspace owner declined this request.
            </Notice>
          )}
          <AuthForm
            schema={tokenInputSchema}
            fields={[tokenField]}
            initialValues={{ token: initialToken }}
            submitLabel="Accept invitation"
            secondaryAction={{
              label: recoveryState
                ? 'Check invitation request'
                : 'Request new invitation',
              run: async (values) => {
                const response = await recover({ token: values.token }).unwrap()
                if (response.state === 'ACTIVE') {
                  await openWorkspace(response.workspaceId)
                  return
                }
                setRecoveryState(response.state)
                if (response.state === 'PENDING') setRequestNotice(true)
              },
            }}
            onSubmit={async (values) => {
              const accepted = await accept({
                token: values.token,
                idempotencyKey,
              }).unwrap()
              await openWorkspace(accepted.membership.workspaceId)
            }}
          />
        </>
      )}
      <FeedbackDialog
        open={requestNotice}
        title="Request sent"
        description="The workspace owner can approve or reject your invitation request."
        onClose={() => setRequestNotice(false)}
      />
    </AuthCard>
  )
}
