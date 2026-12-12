import { rememberPlan } from '@/features/auth/utils/planIntent'
import { signedOut } from '@/features/auth/store/authSlice'
import {
  bootstrapSession,
  clearPrivateCaches,
  refreshIdentity,
} from '@/features/auth/store/session'
import { StatePanel } from '@/shared/components/Feedback'
import { RouteFocus } from '@/shared/components/RouteFocus'
import { useAppDispatch, useAppSelector } from '@/shared/hooks/useAppStore'
import { safeReturnDestination } from '@/shared/utils/returnDestination'
import { useEffect } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'

export function SessionBoundary() {
  const dispatch = useAppDispatch()
  const status = useAppSelector((s) => s.auth.status)
  const { pathname } = useLocation()

  // Public pages and client access should remain available
  // independently of agency session initialization.
  const publicPath = pathname.replace(/\/+$/, '') || '/'
  const independent =
    publicPath === '/' ||
    publicPath === '/how-it-works' ||
    publicPath === '/about' ||
    publicPath === '/help' ||
    publicPath === '/privacy' ||
    publicPath === '/terms' ||
    publicPath === '/pricing' ||
    pathname.startsWith('/client/')

  useEffect(() => {
    void dispatch(bootstrapSession())
  }, [dispatch])

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return

    const channel = new BroadcastChannel('collector-session')

    channel.onmessage = (event) => {
      if (event.data === 'logout') {
        rememberPlan(null)
        dispatch(signedOut())
        dispatch(clearPrivateCaches())
      } else if (event.data === 'private-data-changed') {
        dispatch(clearPrivateCaches())
      }
    }

    return () => channel.close()
  }, [dispatch])

  useEffect(() => {
    if (status !== 'authenticated') return

    const refresh = () => {
      void dispatch(refreshIdentity())
    }

    window.addEventListener('focus', refresh)
    window.addEventListener('online', refresh)

    return () => {
      window.removeEventListener('focus', refresh)
      window.removeEventListener('online', refresh)
    }
  }, [dispatch, status])

  if (status === 'loading' && !independent) {
    return (
      <main id="main-content" tabIndex={-1}>
        <StatePanel
          kind="loading"
          title="Opening your session"
          description="Checking your access securely…"
        />
      </main>
    )
  }

  if (status === 'error' && !independent) {
    return (
      <main id="main-content" tabIndex={-1}>
        <StatePanel
          kind="error"
          title="We couldn’t check your session"
          description="Check your connection, then try again."
          action={
            <button
              type="button"
              className="secondary-button"
              onClick={() => void dispatch(bootstrapSession())}
            >
              Try again
            </button>
          }
        />
      </main>
    )
  }

  return (
    <>
      <RouteFocus />
      <Outlet />
    </>
  )
}

export function RequireAgency() {
  const status = useAppSelector((s) => s.auth.status)
  const location = useLocation()

  return status === 'authenticated' ? (
    <Outlet />
  ) : (
    <Navigate
      replace
      to={`/sign-in?returnTo=${encodeURIComponent(
        safeReturnDestination(location.pathname + location.search),
      )}`}
    />
  )
}
