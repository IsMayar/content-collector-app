import {
  paidPlan,
  withPlan,
  workspaceDestination,
} from '@/features/auth/utils/planIntent'
import { useAppSelector } from '@/shared/hooks/useAppStore'
import { Navigate, useSearchParams } from 'react-router'

export function WorkspaceEntry() {
  const state = useAppSelector((s) => s.auth)
  const [params] = useSearchParams()
  const plan = paidPlan(params.get('plan'))
  return (
    <Navigate
      replace
      to={
        state.workspaceId
          ? workspaceDestination(state.workspaceId, plan)
          : withPlan('/app/onboarding', plan)
      }
    />
  )
}
