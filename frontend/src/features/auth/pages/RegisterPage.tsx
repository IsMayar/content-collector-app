import {
  paidPlan,
  planName,
  rememberPlan,
  withPlan,
} from '@/features/auth/utils/planIntent'
import { authApi } from '@/features/auth/api/authApi'
import { AuthCard, AuthHeading } from '@/features/auth/components/AuthCard'
import {
  confirmPassword,
  email,
  newPassword,
} from '@/features/auth/components/authFields'
import { AuthForm } from '@/features/auth/components/AuthForm'
import { signUpSchema } from '@/features/auth/schemas/accountSchemas'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useState } from 'react'
import { EligibilityScreen } from '@/shared/components/EligibilityScreen'

export function RegisterPage() {
  const [register] = authApi.useRegisterMutation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const plan = paidPlan(params.get('plan'))
  const [eligible, setEligible] = useState(!import.meta.env.PROD)

  return (
    <AuthCard>
      <AuthHeading
        title="Create an account"
        description={
          plan
            ? `Create a free account, then review ${planName(plan)} in workspace Billing.`
            : 'Start collecting content with your team and clients.'
        }
      />

      {!eligible ? (
        <EligibilityScreen onEligible={() => setEligible(true)} />
      ) : (
        <AuthForm
          schema={signUpSchema}
          fields={[
            {
              name: 'displayName',
              label: 'Your name',
              autoComplete: 'name',
              placeholder: 'Enter your full name',
            },
            email,
            {
              ...newPassword,
              label: 'Password',
            },
            confirmPassword,
          ]}
          submitLabel="Create account"
          onSubmit={async (values) => {
            await register({
              email: values.email,
              displayName: values.displayName,
              password: values.password,
              ...(import.meta.env.PROD ? { eligibilityConfirmed: true } : {}),
            }).unwrap()

            rememberPlan(plan)
            navigate(withPlan('/verify-email', plan), { replace: true })
          }}
        />
      )}

      <p className="mt-5 border-t border-slate-200 pt-4 text-center text-[13px] text-slate-600">
        Already have an account?{' '}
        <Link
          to={withPlan('/sign-in', plan)}
          className="font-semibold text-blue-700 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </AuthCard>
  )
}
