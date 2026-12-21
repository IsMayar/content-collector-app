import {
  tokenInputSchema,
  resetSchema,
} from '@/features/auth/schemas/accountSchemas'
import { routes } from '@/app/router/AppRouter'
import { createAppStore } from '@/app/store/store'
import { authApi } from '@/features/auth/api/authApi'
import { rememberPlan } from '@/features/auth/utils/planIntent'
import { agencyId, demoPassword, soloId } from '@/mocks/fixtures'
import { mockState } from '@/mocks/handlers'
import { clientApi } from '@/services/api/clientApi'
import { Notifications } from '@/shared/components/Feedback'
import { safeReturnDestination } from '@/shared/utils/returnDestination'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { delay, http, HttpResponse } from 'msw'
import { Provider } from 'react-redux'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { server } from './setup'

function mount(path = '/sign-in') {
  const store = createAppStore()
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <Provider store={store}>
      <Notifications>
        <RouterProvider router={router} />
      </Notifications>
    </Provider>,
  )
  return { store, router, user: userEvent.setup() }
}
async function signIn(
  user: ReturnType<typeof userEvent.setup>,
  email = 'owner@studio.example',
  password = demoPassword,
) {
  // Exercise the real paste/input path without dozens of unrelated per-key
  // React renders. Keyboard entry/focus is covered by the browser suite.
  await user.click(await screen.findByLabelText('Email address'))
  await user.paste(email)
  await user.click(screen.getByLabelText('Password', { exact: true }))
  await user.paste(password)
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
}
it('opens email-code entry immediately after successful account registration', async () => {
  const { user, router } = mount('/sign-up')
  await user.type(await screen.findByLabelText('Your name'), 'Robin Demo')
  await user.type(
    screen.getByLabelText('Email address'),
    'new-account@example.test',
  )
  await user.type(
    screen.getByLabelText('Password', { exact: true }),
    demoPassword,
  )
  await user.type(
    screen.getByLabelText('Confirm password', { exact: true }),
    demoPassword,
  )
  const agreement = screen.getByRole('checkbox', {
    name: /I agree to the Terms of Service/,
  })
  const submit = screen.getByRole('button', { name: 'Create account' })
  expect(
    screen.queryByRole('heading', { name: 'Before you continue' }),
  ).not.toBeInTheDocument()
  expect(agreement).not.toBeChecked()
  expect(submit).toBeDisabled()
  await user.click(agreement)
  expect(submit).toBeEnabled()
  await user.click(agreement)
  expect(submit).toBeDisabled()
  await user.click(agreement)
  await user.click(submit)

  expect(
    await screen.findByRole('heading', { name: 'Verify your email' }),
  ).toBeVisible()
  expect(router.state.location.pathname).toBe('/verify-email')
  expect(screen.getByLabelText('Email link code')).toBeVisible()
  expect(
    screen.queryByRole('link', { name: 'Verify your email' }),
  ).not.toBeInTheDocument()
})
it.each(['solo', 'agency'] as const)(
  'preserves %s from registration through onboarding without granting paid access',
  async (plan) => {
    const { user, router } = mount('/sign-up?plan=' + plan)
    try {
      await user.click(await screen.findByLabelText('Your name'))
      await user.paste('Robin Demo')
      await user.click(screen.getByLabelText('Email address'))
      await user.paste('new-plan@example.test')
      await user.click(screen.getByLabelText('Password', { exact: true }))
      await user.paste(demoPassword)
      await user.click(
        screen.getByLabelText('Confirm password', { exact: true }),
      )
      await user.paste(demoPassword)
      await user.click(
        screen.getByRole('checkbox', {
          name: /I agree to the Terms of Service/,
        }),
      )
      await user.click(screen.getByRole('button', { name: 'Create account' }))
      await screen.findByRole('heading', { name: 'Verify your email' })
      expect(router.state.location.search).toBe('?plan=' + plan)
      await user.type(screen.getByLabelText('Email link code'), 'verify-valid')
      await user.click(screen.getByRole('button', { name: 'Verify email' }))
      await screen.findByText('Your email is verified. You can now sign in.')
      await user.click(screen.getByRole('link', { name: 'Back to sign in' }))
      await signIn(user, 'new-plan@example.test')
      await screen.findByRole('heading', {
        name: 'Let’s set up your workspace.',
      })
      expect(router.state.location.pathname).toBe('/app/onboarding')
      expect(router.state.location.search).toBe('?plan=' + plan)
      expect(document.querySelector('input[name="planKey"]')).toHaveValue(
        'FREE',
      )
      expect(localStorage.getItem('collector-plan-intent')).toBeNull()
    } finally {
      rememberPlan(null)
    }
  },
)
it('keeps the registration form open if registration fails', async () => {
  server.use(
    http.post('http://localhost:5173/api/v1/auth/register', () =>
      HttpResponse.json(
        { detail: 'Registration unavailable' },
        { status: 503 },
      ),
    ),
  )
  const { user, router } = mount('/sign-up')
  await user.type(await screen.findByLabelText('Your name'), 'Robin Demo')
  await user.type(screen.getByLabelText('Email address'), 'failed@example.test')
  await user.type(
    screen.getByLabelText('Password', { exact: true }),
    demoPassword,
  )
  await user.type(
    screen.getByLabelText('Confirm password', { exact: true }),
    demoPassword,
  )
  await user.click(
    screen.getByRole('checkbox', { name: /I agree to the Terms of Service/ }),
  )
  await user.click(screen.getByRole('button', { name: 'Create account' }))

  expect(await screen.findByRole('alert')).toBeVisible()
  expect(router.state.location.pathname).toBe('/sign-up')
  expect(screen.getByLabelText('Email address')).toHaveValue(
    'failed@example.test',
  )
})
describe('safe return destinations', () => {
  it('keeps client access independent of an unavailable agency session service', async () => {
    server.use(
      http.get('http://localhost:5173/api/v1/auth/csrf', () =>
        HttpResponse.json({ detail: 'Unavailable' }, { status: 503 }),
      ),
    )
    const { store } = mount('/client/access')
    expect(
      await screen.findByRole('heading', {
        name: 'Request a project link',
      }),
    ).toBeVisible()
    expect(store.getState().auth.status).not.toBe('authenticated')
    expect(
      screen.queryByRole('heading', { name: 'We couldn’t check your session' }),
    ).not.toBeInTheDocument()
  })
  it('keeps an in-flight client exchange independent of an anonymous agency bootstrap', async () => {
    let finishRefresh!: () => void
    let finishClientCsrf!: () => void
    let refreshSeen!: () => void
    let clientCsrfSeen!: () => void
    const refreshReady = new Promise<void>((resolve) => {
      refreshSeen = resolve
    })
    const clientCsrfReady = new Promise<void>((resolve) => {
      clientCsrfSeen = resolve
    })
    const refreshGate = new Promise<void>((resolve) => {
      finishRefresh = resolve
    })
    const clientGate = new Promise<void>((resolve) => {
      finishClientCsrf = resolve
    })
    let csrfCalls = 0
    server.use(
      http.get('http://localhost:5173/api/v1/auth/csrf', async () => {
        if (++csrfCalls > 1) {
          clientCsrfSeen()
          await clientGate
        }
        return HttpResponse.json({ token: mockState.csrf })
      }),
      http.post('http://localhost:5173/api/v1/auth/refresh', async () => {
        refreshSeen()
        await refreshGate
        return HttpResponse.json(
          { code: 'INVALID_CREDENTIALS' },
          { status: 401 },
        )
      }),
    )
    try {
      const { store, user } = mount('/client/access#token=client-demo')
      await refreshReady
      await user.click(
        await screen.findByRole('button', { name: 'Open my project' }),
      )
      await clientCsrfReady
      finishRefresh()
      await waitFor(() =>
        expect(store.getState().auth.status).toBe('anonymous'),
      )
      finishClientCsrf()
      expect(
        (await screen.findAllByRole('button', { name: 'Continue section' }))[0],
      ).toBeVisible()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    } finally {
      finishRefresh()
      finishClientCsrf()
    }
  })
  it.each([
    'https://evil.test',
    '//evil.test',
    '/\\evil.test',
    '/%2f%2fevil.test',
    '/app/../sign-in',
    '/sign-in',
    '/app%0aevil',
    'javascript:alert(1)',
  ])('rejects %s', (input) => {
    expect(safeReturnDestination(input)).toBe('/app')
  })
  it('preserves a permitted internal workspace path', () => {
    expect(
      safeReturnDestination(`/app/w/${agencyId}/overview?tab=content`),
    ).toBe(`/app/w/${agencyId}/overview?tab=content`)
  })
})
describe('authentication through real RTK Query requests intercepted by MSW', () => {
  it('redirects protected routes and preserves a safe destination', async () => {
    const { router } = mount(`/app/w/${agencyId}/overview`)
    await screen.findByRole('heading', { name: 'Welcome back' })
    expect(router.state.location.pathname).toBe('/sign-in')
    expect(
      new URLSearchParams(router.state.location.search).get('returnTo'),
    ).toBe(`/app/w/${agencyId}/overview`)
  })
  it('validates fields without sending a login', async () => {
    const { user } = mount()
    await user.click(await screen.findByRole('button', { name: 'Sign in' }))
    expect(
      await screen.findByText('Enter a valid email address.'),
    ).toBeVisible()
    expect(screen.getByText('Enter your password.')).toBeVisible()
    expect(mockState.activeEmail).toBeNull()
    await waitFor(() =>
      expect(screen.getByLabelText('Email address')).toHaveFocus(),
    )
  })
  it('signs in, follows the return destination and keeps tokens out of browser storage', async () => {
    const { user, router, store } = mount(
      `/sign-in?returnTo=${encodeURIComponent(`/app/w/${agencyId}/overview`)}`,
    )
    await signIn(user)
    await screen.findByRole('heading', { name: 'Welcome back, Alex' })
    expect(router.state.location.pathname).toBe(`/app/w/${agencyId}/overview`)
    expect(store.getState().auth.status).toBe('authenticated')
    expect(localStorage.length).toBe(0)
    expect(sessionStorage.length).toBe(0)
  })
  it('shows invalid credentials and never enters protected content', async () => {
    const { user, store } = mount()
    await signIn(user, 'owner@studio.example', 'incorrect-password')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Email or password is incorrect',
    )
    expect(store.getState().auth.status).toBe('anonymous')
  })
  it('uses a generic recovery confirmation for an unknown address', async () => {
    const { user } = mount('/forgot-password')
    await user.type(
      await screen.findByLabelText('Email address'),
      'unknown@example.test',
    )
    await user.click(
      screen.getByRole('button', { name: 'Send reset instructions' }),
    )
    expect(await screen.findByRole('status')).toHaveTextContent(
      'If an account matches that email',
    )
  })
  it('does not follow an external return destination after login', async () => {
    const { user, router } = mount('/sign-in?returnTo=https://evil.test')
    await signIn(user)
    await screen.findByRole('heading', { name: 'Welcome back, Alex' })
    expect(router.state.location.pathname).toBe(`/app/w/${agencyId}/overview`)
  })
  it('clears both API caches and local session after confirmed logout', async () => {
    const { user, store } = mount()
    await signIn(user)
    await screen.findByRole('heading', { name: 'Welcome back, Alex' })
    const clientWithProbe = clientApi.injectEndpoints({
      endpoints: (build) => ({
        testProbe: build.query<{ private: boolean }, void>({
          queryFn: () => ({ data: { private: true } }),
        }),
      }),
    })
    await store
      .dispatch(clientWithProbe.endpoints.testProbe.initiate())
      .unwrap()
    expect(Object.keys(store.getState().clientApi.queries)).toHaveLength(1)
    await user.click(
      screen.getByRole('button', { name: /Profile and settings$/ }),
    )
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    const dialog = await screen.findByRole('dialog')
    const buttons = dialog.querySelectorAll('button')
    await user.click(buttons[1])
    await screen.findByRole('heading', { name: 'Welcome back' })
    expect(store.getState().auth.accessToken).toBeNull()
    expect(store.getState().auth.memberships).toEqual([])
    expect(store.getState().agencyApi.queries).toEqual({})
    expect(store.getState().clientApi.queries).toEqual({})
  })
  it('hides owner navigation and denies its route for a member', async () => {
    const { user, router } = mount()
    await signIn(user, 'member@studio.example')
    await screen.findByRole('heading', { name: 'Good morning, Jamie' })
    expect(
      screen.queryByRole('link', { name: /Owner access/ }),
    ).not.toBeInTheDocument()
    await router.navigate(`/app/w/${agencyId}/access-foundation`)
    expect(
      await screen.findByRole('heading', {
        name: 'This space isn’t available to your account',
      }),
    ).toBeVisible()
  })
  it('switches workspace and changes owner navigation to member navigation', async () => {
    const { user, store } = mount()
    await signIn(user)
    await screen.findByRole('heading', { name: 'Welcome back, Alex' })
    await user.selectOptions(screen.getByLabelText('Workspace'), soloId)
    await waitFor(() => expect(store.getState().auth.workspaceId).toBe(soloId))
    expect(
      screen.queryByRole('link', { name: /Owner access/ }),
    ).not.toBeInTheDocument()
  })
  it('shows expired verification feedback without claiming success', async () => {
    const { user } = mount('/verify-email')
    await user.type(
      await screen.findByLabelText('Email link code'),
      'verify-expired',
    )
    await user.click(screen.getByRole('button', { name: 'Verify email' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This link has expired',
    )
  })
  it('restores a server-side session through refresh and /me', async () => {
    mockState.activeEmail = 'solo@studio.example'
    mockState.token = 'synthetic-existing-session'
    const { store } = mount('/app')
    await screen.findByRole('heading', { name: 'Welcome back, Sam' })
    expect(store.getState().auth.workspaceId).toBe(soloId)
  })
  it('shares one refresh across concurrent expired bearer requests', async () => {
    const { user, store } = mount()
    await signIn(user)
    await screen.findByRole('heading', { name: 'Welcome back, Alex' })
    let refreshCount = 0
    server.use(
      http.post('http://localhost:5173/api/v1/auth/refresh', async () => {
        refreshCount++
        await delay(100)
        mockState.token = 'rotated-token'
        return HttpResponse.json({
          accessToken: mockState.token,
          expiresIn: 300,
        })
      }),
      http.get('http://localhost:5173/api/v1/probe/:id', ({ request }) =>
        request.headers.get('Authorization') === 'Bearer rotated-token'
          ? HttpResponse.json({ ok: true })
          : HttpResponse.json({}, { status: 401 }),
      ),
    )
    const probes = authApi.injectEndpoints({
      endpoints: (build) => ({
        probe: build.query<{ ok: boolean }, number>({
          query: (id) => `probe/${id}`,
        }),
      }),
    })
    const results = await Promise.all(
      [1, 2].map((id) =>
        store.dispatch(probes.endpoints.probe.initiate(id)).unwrap(),
      ),
    )
    expect(results).toEqual([{ ok: true }, { ok: true }])
    expect(refreshCount).toBe(1)
  })
  it('clears identity and private caches when refresh confirms session expiry', async () => {
    const { user, store } = mount()
    await signIn(user)
    await screen.findByRole('heading', { name: 'Welcome back, Alex' })
    mockState.activeEmail = null
    await store.dispatch(
      authApi.endpoints.me.initiate(undefined, {
        forceRefetch: true,
        subscribe: false,
      }),
    )
    await waitFor(() => expect(store.getState().auth.status).toBe('anonymous'))
    expect(store.getState().auth.accessToken).toBeNull()
    expect(store.getState().agencyApi.queries).toEqual({})
  })
  it('keeps entered email after a network sign-in failure', async () => {
    const { user } = mount()
    await signIn(user, 'offline@studio.example')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Check your connection',
    )
    expect(screen.getByLabelText('Email address')).toHaveValue(
      'offline@studio.example',
    )
  })
  it('resets a valid password without automatically signing the account in', async () => {
    const { user, store } = mount('/reset-password')
    await user.type(
      await screen.findByLabelText('Email link code'),
      'reset-valid',
    )
    await user.type(
      screen.getByLabelText('New password', { exact: true }),
      'UpdatedPassword2026',
    )
    await user.type(
      screen.getByLabelText('Confirm password', { exact: true }),
      'UpdatedPassword2026',
    )
    await user.click(screen.getByRole('button', { name: 'Reset password' }))
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Your password was reset',
    )
    expect(store.getState().auth.status).toBe('anonymous')
    expect(mockState.accounts['owner@studio.example'].password).toBe(
      'UpdatedPassword2026',
    )
  })
})
it('drops revoked membership navigation and private caches on the next bootstrap', async () => {
  const { user, store, router } = mount()
  await signIn(user)
  await screen.findByRole('heading', { name: 'Welcome back, Alex' })
  const probe = clientApi.injectEndpoints({
    endpoints: (build) => ({
      revokedMembershipProbe: build.query<{ private: boolean }, void>({
        queryFn: () => ({ data: { private: true } }),
      }),
    }),
  })
  await store
    .dispatch(probe.endpoints.revokedMembershipProbe.initiate())
    .unwrap()
  const { bootstrapSession } = await import('@/features/auth/store/session')
  server.use(
    http.get('http://localhost:5173/api/v1/me', () =>
      HttpResponse.json({ user: store.getState().auth.user, memberships: [] }),
    ),
  )
  await store.dispatch(bootstrapSession())
  await waitFor(() => expect(store.getState().auth.memberships).toEqual([]))
  expect(store.getState().auth.workspaceId).toBeNull()
  expect(store.getState().clientApi.queries).toEqual({})
  await router.navigate(`/app/w/${agencyId}/overview`)
  expect(
    await screen.findByRole('heading', {
      name: 'This space isn’t available to your account',
    }),
  ).toBeVisible()
})
it('restores the authorized URL workspace as the active selection after reload', async () => {
  mockState.activeEmail = 'owner@studio.example'
  mockState.token = 'synthetic-existing-session'
  const { store } = mount(`/app/w/${soloId}/overview`)
  await waitFor(() =>
    expect(store.getState().auth.status).toBe('authenticated'),
  )
  await waitFor(() => expect(store.getState().auth.workspaceId).toBe(soloId))
  expect(screen.getByLabelText('Workspace')).toHaveValue(soloId)
})
it('ignores an unrelated workspace selection without discarding current private caches', async () => {
  const { user, store } = mount()
  await signIn(user)
  await screen.findByRole('heading', { name: 'Welcome back, Alex' })
  const probe = clientApi.injectEndpoints({
    endpoints: (build) => ({
      invalidSwitchProbe: build.query<{ private: boolean }, void>({
        queryFn: () => ({ data: { private: true } }),
      }),
    }),
  })
  await store.dispatch(probe.endpoints.invalidSwitchProbe.initiate()).unwrap()
  const before = Object.keys(store.getState().clientApi.queries)
  const selected = store.getState().auth.workspaceId
  const { selectWorkspace } = await import('@/features/auth/store/session')
  store.dispatch(selectWorkspace('unrelated-workspace'))
  expect(store.getState().auth.workspaceId).toBe(selected)
  expect(Object.keys(store.getState().clientApi.queries)).toEqual(before)
})

it('serializes live identity reconciliation before explicit bootstrap without restoring stale memberships', async () => {
  const { user, store } = mount()
  await signIn(user)
  await screen.findByRole('heading', { name: 'Welcome back, Alex' })
  const previous = {
    user: store.getState().auth.user,
    memberships: store.getState().auth.memberships,
  }
  let release!: () => void
  let started!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const ready = new Promise<void>((resolve) => {
    started = resolve
  })
  let reads = 0
  server.use(
    http.get('http://localhost:5173/api/v1/me', async () => {
      reads++
      if (reads === 1) {
        started()
        await gate
        return HttpResponse.json(previous)
      }
      return HttpResponse.json({ user: previous.user, memberships: [] })
    }),
  )
  const { refreshIdentity, bootstrapSession } =
    await import('@/features/auth/store/session')
  const identity = store.dispatch(refreshIdentity())
  await ready
  const bootstrap = store.dispatch(bootstrapSession())
  expect(store.getState().auth.status).toBe('authenticated')
  expect(reads).toBe(1)
  release()
  await identity
  await bootstrap
  expect(store.getState().auth.status).toBe('authenticated')
  expect(store.getState().auth.memberships).toEqual([])
  expect(store.getState().auth.workspaceId).toBeNull()
  expect(reads).toBe(2)
})

it('accepts same-origin verification and reset URLs without submitting the URL itself', () => {
  const token = 'a'.repeat(43)
  expect(
    tokenInputSchema.parse({
      token: window.location.origin + '/verify-email#token=' + token,
    }).token,
  ).toBe(token)
  expect(
    tokenInputSchema.safeParse({
      token: 'https://example.test/verify-email#token=' + token,
    }).success,
  ).toBe(false)
  expect(
    tokenInputSchema.safeParse({
      token: window.location.origin + '/reset-password#token=' + token,
    }).success,
  ).toBe(false)
  const password = 'Strong test password'
  expect(
    resetSchema.parse({
      token: window.location.origin + '/reset-password?token=' + token,
      password,
      confirmPassword: password,
    }).token,
  ).toBe(token)
})

it('captures a verification link arriving at an already open page without auto-submitting', async () => {
  const { tokenVault } = await import('@/features/auth/utils/actionToken')
  tokenVault.clear()
  const token = 'v'.repeat(43)
  let calls = 0
  server.use(
    http.post(
      'http://localhost:5173/api/v1/auth/verify-email',
      async ({ request }) => {
        calls++
        expect(await request.json()).toEqual({ token })
        return HttpResponse.json({ verified: true })
      },
    ),
  )
  const { router, user } = mount('/verify-email')
  expect(await screen.findByLabelText('Email link code')).toHaveValue('')
  history.replaceState(history.state, '', '/verify-email#token=' + token)
  await router.navigate('/verify-email#token=' + token)
  await waitFor(() =>
    expect(screen.getByLabelText('Email link code')).toHaveValue(token),
  )
  expect(location.hash).toBe('')
  expect(calls).toBe(0)
  await user.click(screen.getByRole('button', { name: 'Verify email' }))
  expect(
    await screen.findByText('Your email is verified. You can now sign in.'),
  ).toBeVisible()
  expect(calls).toBe(1)
})
