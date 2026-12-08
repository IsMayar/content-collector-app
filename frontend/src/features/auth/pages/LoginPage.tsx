import { pendingPlan, withPlan } from '@/features/auth/utils/planIntent'
import { AuthCard, AuthHeading } from '@/features/auth/components/AuthCard'
import { LoginForm } from '@/features/auth/components/LoginForm'
import { Link, useSearchParams } from 'react-router'

export function LoginPage() {
  const [params] = useSearchParams()
  const plan = pendingPlan(params)
  return (
    <AuthCard>
      <AuthHeading
        title="Welcome back"
        description="Sign in to your account."
      />
      <LoginForm />
      <nav
        aria-label="Account recovery"
        className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[13px]"
      >
        <Link
          to="/forgot-password"
          className="font-medium text-blue-700 hover:underline"
        >
          Forgot password?
        </Link>
      </nav>
      <p className="mt-6 border-t border-slate-200 pt-4 text-center text-[13px] text-slate-600">
        Don't have an account?{' '}
        <Link
          to={withPlan('/sign-up', plan)}
          className="font-semibold text-blue-700 hover:underline"
        >
          Create one
        </Link>
      </p>
    </AuthCard>
  )
}
