import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { RemindersPanel } from '@/features/reminders/components/RemindersPanel'
import { ClientPreferences } from '@/features/client/components/ClientPreferences'
import { validateProductRead } from '@/services/api/resourceSchemas'
vi.mock('@/config/env', () => ({ env: { mocksEnabled: false } }))
const mocks = vi.hoisted(() => ({
  run: vi.fn(),
  smsAvailable: false,
  timezone: 'Asia/Kabul' as string | null,
}))
const rule = {
  id: 'rule',
  channel: 'EMAIL',
  daysRelativeToDueDate: -3,
  localTime: '10:00',
  weekdaysOnly: true,
}
const policy = {
  version: 2,
  enabled: true,
  paused: false,
  timezone: 'Asia/Kabul',
  rules: [rule],
}
vi.mock('@/shared/hooks/useCommand', () => ({
  useCommand: () => ({
    run: mocks.run,
    pending: false,
    error: '',
    clear: vi.fn(),
  }),
}))
vi.mock('@/services/api/resourceApi', () => ({
  useData: (path: string) => ({
    data: path.endsWith('reminder-policy')
      ? { policy }
      : path.split('?')[0].endsWith('contacts')
        ? { data: [{ id: 'contact', name: 'Sarah', state: 'ACTIVE' }] }
        : { data: [] },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  usePortalData: () => ({
    data: {
      emailEnabled: true,
      timezone: mocks.timezone,
      smsStatus: 'NOT_CONFIGURED',
      smsAvailable: mocks.smsAvailable,
      smsConsentTextVersion: '2026-11-03',
      smsUsage: {
        allowance: 25,
        usedSegments: 2,
        reservedSegments: 1,
        spendingLimitMicrousd: 1000000,
      },
    },
    isError: false,
  }),
}))
beforeEach(() => {
  mocks.run.mockReset()
  mocks.smsAvailable = false
  mocks.timezone = 'Asia/Kabul'
})
it('reads wrapped policy and saves explicit enabled rules with optimistic version', async () => {
  mocks.run.mockResolvedValue({ policy })
  render(<RemindersPanel root="workspaces/w/projects/p" />)
  expect(screen.getByLabelText('Time')).toHaveValue('10:00')
  await userEvent.click(screen.getByLabelText('Include reminder'))
  await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
  expect(mocks.run).toHaveBeenCalledWith(
    'workspaces/w/projects/p/reminder-policy',
    expect.objectContaining({
      rules: [],
      expectedVersion: 2,
      timezone: 'Asia/Kabul',
    }),
    'PUT',
  )
  expect(
    await screen.findByText('Reminder settings saved.'),
  ).toBeInTheDocument()
})
it('uses wrapped preview and confirms queuing only after server acknowledgment', async () => {
  mocks.run.mockResolvedValueOnce({
    preview: {
      channel: 'EMAIL',
      subject: 'Reminder',
      body: 'Two required items',
      eligible: true,
      reasons: [],
      estimatedSegments: null,
    },
  })
  render(<RemindersPanel root="workspaces/w/projects/p" />)
  await userEvent.click(screen.getByRole('button', { name: 'Preview email' }))
  await userEvent.selectOptions(
    screen.getByLabelText('Client contact'),
    'contact',
  )
  await userEvent.click(screen.getByRole('button', { name: 'Preview' }))
  expect(await screen.findByText('Two required items')).toBeInTheDocument()
  let finish!: (v: unknown) => void
  mocks.run.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve
      }),
  )
  await userEvent.click(screen.getByRole('button', { name: 'Send now' }))
  expect(screen.queryByText(/Email reminder queued/)).not.toBeInTheDocument()
  finish({ jobId: 'job' })
  await waitFor(() =>
    expect(screen.getByText(/Email reminder queued/)).toBeInTheDocument(),
  )
})
it('live email preferences never expose unimplemented SMS controls', async () => {
  mocks.run.mockResolvedValue({ preferences: { emailEnabled: false } })
  render(<ClientPreferences root="client/projects/p" emailOnly />)
  expect(
    screen.queryByRole('button', { name: 'Send verification code' }),
  ).not.toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Opt out of SMS' }),
  ).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('switch', { name: /Email reminders/ }))
  await userEvent.click(
    screen.getByRole('button', { name: 'Save preferences' }),
  )
  expect(mocks.run).toHaveBeenCalledWith(
    'client/projects/p/notification-preferences',
    { emailEnabled: false, timezone: 'Asia/Kabul' },
    'PUT',
  )
})
it('rejects obsolete policy and invalid delivery response shapes', () => {
  expect(
    validateProductRead('workspaces/w/projects/p/reminder-policy', policy)
      .success,
  ).toBe(false)
  expect(
    validateProductRead('workspaces/w/projects/p/reminder-policy', { policy })
      .success,
  ).toBe(true)
  expect(
    validateProductRead('workspaces/w/projects/p/deliveries', {
      data: [{ id: 'a', state: 'SENT' }],
    }).success,
  ).toBe(false)
})

it('keeps retired SMS enrollment hidden even when the backend reports availability', () => {
  mocks.smsAvailable = true
  render(<ClientPreferences root="client/projects/p" />)
  expect(screen.queryByLabelText('US mobile number')).not.toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Send verification code' }),
  ).not.toBeInTheDocument()
  expect(screen.getByRole('switch', { name: /Email reminders/ })).toBeVisible()
  expect(mocks.run).not.toHaveBeenCalled()
})
it('does not report email preference success when the server rejects the save', async () => {
  mocks.run.mockResolvedValue(undefined)
  render(<ClientPreferences root="client/projects/p" />)
  await userEvent.click(screen.getByRole('switch', { name: /Email reminders/ }))
  await userEvent.click(
    screen.getByRole('button', { name: 'Save preferences' }),
  )
  expect(mocks.run).toHaveBeenCalledWith(
    'client/projects/p/notification-preferences',
    { emailEnabled: false, timezone: 'Asia/Kabul' },
    'PUT',
  )
  expect(screen.queryByText('Preferences saved.')).not.toBeInTheDocument()
  expect(
    screen.getByRole('switch', { name: /Email reminders/ }),
  ).not.toBeChecked()
})
it('email opt-out remains independent of SMS timezone enrollment', async () => {
  mocks.timezone = null
  mocks.run.mockResolvedValue({
    preferences: { emailEnabled: false, timezone: null },
  })
  render(<ClientPreferences root="client/projects/p" />)
  await userEvent.click(screen.getByRole('switch', { name: /Email reminders/ }))
  await userEvent.click(
    screen.getByRole('button', { name: 'Save preferences' }),
  )
  expect(mocks.run).toHaveBeenCalledWith(
    'client/projects/p/notification-preferences',
    { emailEnabled: false, timezone: null },
    'PUT',
  )
  expect(await screen.findByText('Preferences saved.')).toBeInTheDocument()
})
