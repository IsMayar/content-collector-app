import { pendingPlan, withPlan } from '@/features/auth/utils/planIntent'
import { authApi } from '@/features/auth/api/authApi'
import { AuthCard, AuthHeading } from '@/features/auth/components/AuthCard'
import { email, tokenField } from '@/features/auth/components/authFields'
import { AuthForm } from '@/features/auth/components/AuthForm'
import {
  emailSchema,
  tokenInputSchema,
} from '@/features/auth/schemas/accountSchemas'
import { captureToken, tokenVault } from '@/features/auth/utils/actionToken'
import { Notice } from '@/shared/components/Feedback'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'

export function VerifyEmailPage() {
  // A mail link can navigate only the fragment of an already open verification page.
  // Rebuild the form for the captured capability, still requiring an explicit submit.
  useLocation()
  const initialToken = captureToken('verification')
  return <VerificationForm key={initialToken} initialToken={initialToken} />
}
function VerificationForm({ initialToken }: { initialToken: string }) {
  const [params] = useSearchParams()
  const plan = pendingPlan(params)
  const [verify, result] = authApi.useVerifyEmailMutation()
  const [resend, resendResult] = authApi.useResendVerificationMutation()
  const [verified, setVerified] = useState(false)
  const [sent, setSent] = useState(false)

  return (
    <AuthCard>
      <AuthHeading
        title="Verify your email"
        description="Enter the verification code from your email. Links expire after 24 hours."
      />
      {verified ? (
        <Notice tone="success">
          Your email is verified. You can now sign in.
        </Notice>
      ) : (
        <AuthForm
          schema={tokenInputSchema}
          fields={[tokenField]}
          initialValues={{ token: initialToken }}
          submitLabel="Verify email"
          onSubmit={async (values) => {
            await verify({ token: values.token }).unwrap()
            tokenVault.delete('verification')
            result.reset()
            setVerified(true)
          }}
        />
      )}
      {!verified && (
        <details className="group mt-5 rounded-lg border border-slate-200 bg-white px-4 py-3">
          <summary className="cursor-pointer text-[13px] font-semibold text-slate-700">
            Need a new verification link?
          </summary>
          <div className="pt-4">
            {sent ? (
              <Notice>
                If verification is needed for that email, we'll send a fresh
                link.
              </Notice>
            ) : (
              <AuthForm
                schema={emailSchema}
                fields={[email]}
                submitLabel="Resend verification"
                onSubmit={async (values) => {
                  await resend({ email: values.email }).unwrap()
                  resendResult.reset()
                  setSent(true)
                }}
              />
            )}
          </div>
        </details>
      )}
      <Link
        to={withPlan('/sign-in', plan)}
        className="mt-5 inline-flex items-center gap-1.5 text-[13px] font-medium text-blue-700 hover:underline"
      >
        <ArrowLeft size={15} aria-hidden="true" /> Back to sign in
      </Link>
    </AuthCard>
  )
}
