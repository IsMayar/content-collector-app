import { InvitationLogo } from '@/features/branding/InvitationLogo'
import { createAppStore } from '@/app/store/store'
import { BrandImageEditor } from '@/features/branding/BrandImageEditor'
import { BrandAvatar } from '@/features/branding/BrandAvatar'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { Provider } from 'react-redux'
import { expect, it } from 'vitest'
import { server } from './setup'

it('falls back to initials when no photo exists', () => {
  render(<BrandAvatar name="Alex Morgan" />)
  expect(screen.getByText('AM')).toBeVisible()
})

it('uploads and removes a profile photo with the existing CSRF request flow', async () => {
  let image: string | null = null
  const path = '*/api/v1/branding/me'
  server.use(
    http.get(path, () => HttpResponse.json({ image })),
    http.put(path, ({ request }) => {
      expect(request.headers.get('X-XSRF-TOKEN')).toBeTruthy()
      expect(request.headers.get('Content-Type')).toBe('image/png')
      image =
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5xkAAAAASUVORK5CYII='
      return HttpResponse.json({ image })
    }),
    http.delete(path, () => {
      image = null
      return HttpResponse.json({ image })
    }),
  )
  render(
    <Provider store={createAppStore()}>
      <BrandImageEditor path="branding/me" name="Alex Morgan" />
    </Provider>,
  )
  const user = userEvent.setup()
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Upload photo' })).toBeEnabled(),
  )
  await user.upload(
    screen.getByLabelText('Choose profile picture'),
    new File(['image'], 'photo.png', { type: 'image/png' }),
  )
  expect(await screen.findByText('Image saved.')).toBeVisible()
  await user.click(await screen.findByRole('button', { name: 'Remove' }))
  expect(await screen.findByText('Image removed.')).toBeVisible()
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Upload photo' })).toBeEnabled(),
  )
})

it('displays invitation branding only when the token-scoped response contains a logo', async () => {
  const png =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5xkAAAAASUVORK5CYII='
  server.use(
    http.post('*/api/v1/branding/invitation', async ({ request }) => {
      const body = (await request.json()) as { token: string; team: boolean }
      expect(request.headers.get('X-XSRF-TOKEN')).toBeTruthy()
      return HttpResponse.json({
        image: body.token === 'valid' && !body.team ? png : null,
      })
    }),
  )
  const store = createAppStore()
  const view = render(
    <Provider store={store}>
      <InvitationLogo token="valid" />
    </Provider>,
  )
  expect(await screen.findByAltText('Workspace logo')).toHaveAttribute(
    'src',
    'data:image/png;base64,' + png,
  )
  view.rerender(
    <Provider store={store}>
      <InvitationLogo token="invalid" />
    </Provider>,
  )
  expect(screen.queryByAltText('Workspace logo')).not.toBeInTheDocument()
})
