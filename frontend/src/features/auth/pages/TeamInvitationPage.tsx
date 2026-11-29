import { useInvitationLogo } from '@/features/branding/useInvitationLogo'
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
import { Notice } from '@/shared/components/Feedback'
import { useAppDispatch, useAppSelector } from '@/shared/hooks/useAppStore'
import { useState } from 'react'
import { Link } from 'react-router'

const actionClass =
  'team-invitation-primary mt-4'

export function TeamInvitationPage() {
  const [initialToken] = useState(() => captureToken('invitation'))
  const logo = useInvitationLogo(initialToken, 'TEAM_INVITE')
  const [idempotencyKey] = useState(() => crypto.randomUUID())
  const auth = useAppSelector((s) => s.auth)
  const dispatch = useAppDispatch()
  const [accept, result] = authApi.useAcceptInvitationMutation()
  const [complete, setComplete] = useState('')

  return (
    <AuthCard>
      {!complete && logo && <img src={`data:image/png;base64,${logo}`} alt="Workspace logo" className="mx-auto mb-4 h-14 max-w-40 object-contain" />}
      <AuthHeading
        title="Join your team"
        description={complete ? "You can now open your workspace." : "Use the verified account that matches your invitation email."}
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
          <Notice tone="warning">Verify your email before accepting this invitation.</Notice>
          <Link className={actionClass} to="/verify-email">Verify email</Link>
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
            Expired or used link? Ask the workspace owner for a new invitation.
          </p>
          <AuthForm
            schema={tokenInputSchema}
            fields={[tokenField]}
            initialValues={{ token: initialToken }}
            submitLabel="Accept invitation"
            onSubmit={async (values) => {
              const accepted = await accept({
                token: values.token,
                idempotencyKey,
              }).unwrap()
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
              dispatch(selectWorkspace(accepted.membership.workspaceId))
              setComplete(accepted.membership.workspaceId)
            }}
          />
        </>
      )}
    </AuthCard>
  )
}
