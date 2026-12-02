import { Modal } from '@/shared/components/Modal'
import { BrandImageEditor } from '@/features/branding/BrandImageEditor'
import { logoPath } from '@/features/branding/brandImageApi'
import { BillingPage } from '@/features/billing/pages/BillingPage'
import { DigestPreview } from '@/features/analytics/components/DigestPreview'
import { AccountPanel } from '@/features/auth/components/AccountPanel'
import { OwnershipPanel } from '@/features/workspace/components/OwnershipPanel'
import type { SessionSummary } from '@/features/auth/types/auth.types'
import type { WorkspaceDetail } from '@/features/workspace/types/workspace.types'
import { useData } from '@/services/api/resourceApi'
import { ConfirmDialog, Notice } from '@/shared/components/Feedback'
import { ErrorNotice, Field, QueryState } from '@/shared/components/ProductUI'
import { useCommand } from '@/shared/hooks/useCommand'
import { useWorkspace } from '@/shared/hooks/useWorkspace'
import {
  ArrowUpRight,
  FileText,
  Laptop2,
  ShieldCheck,
  UsersRound,
} from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, useLocation, useSearchParams } from 'react-router'
import './SettingsPage.css'

const inputClass =
  'mt-2 block box-border h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none transition-colors focus:border-blue-600 focus:ring-2 focus:ring-inset focus:ring-blue-500/20'

const outlinedButton =
  'inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50'

const primaryButton =
  'inline-flex min-h-10 items-center justify-center rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50'

export function SettingsPage() {
  const { id } = useWorkspace()
  const location = useLocation()
  return <SettingsContent key={id + location.search + location.hash} />
}

function SettingsContent() {
  const { id, owner, base } = useWorkspace()
  const [search] = useSearchParams()
  const { hash } = useLocation()

  const requestedView = search.get('view') || 'account'

  const aliases = new Map([
    ['digest', 'notifications'],
    ['security', 'account'],
    ['usage', 'billing'],
    ['status', 'billing'],
  ])

  const tab =
    hash === '#daily-digest' && requestedView === 'account'
      ? 'notifications'
      : aliases.get(requestedView) ||
        ([
          'account',
          'notifications',
          'workspace',
          'billing',
          'privacy',
        ].includes(requestedView)
          ? requestedView
          : 'account')

  const workspace = useData<WorkspaceDetail>(`workspaces/${id}`, {
    skip: !owner || tab !== 'workspace',
  })

  const sessions = useData<{ data: SessionSummary[] }>('me/sessions', {
    skip: tab !== 'account',
  })

  const command = useCommand()

  const [message, setMessage] = useState('')

  const [deletion, setDeletion] = useState(false)
  const [sessionTargets, setSessionTargets] = useState<string[]>([])
  const [signingOut, setSigningOut] = useState(false)
  const [sessionError, setSessionError] = useState('')
  const [workspaceDraft, setWorkspaceDraft] = useState<{
    name: string
    timezone: string
  } | null>(null)
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const workspaceName =
    workspaceDraft?.name ?? workspace.data?.workspace.name ?? ''
  const timezone =
    workspaceDraft?.timezone ?? workspace.data?.workspace.timezone ?? ''
  const writable = workspace.data?.entitlements.canWrite === true

  if (requestedView === 'team') {
    return <Navigate replace to={base + '/team'} />
  }

  const titles: Record<string, string> = {
    account: 'My account',
    notifications: 'Notifications',
    workspace: 'Workspace settings',
    billing: 'Billing & usage',
    privacy: 'Privacy & data',
  }

  const descriptions: Record<string, string> = {
    account: 'Manage your profile, security, and signed-in devices.',
    notifications: 'Choose which project updates you receive by email.',
    workspace: 'Manage your workspace details and ownership.',
    billing: 'Review your plan, subscription, and resource usage.',
    privacy: 'Policies and information about your data.',
  }

  return (
    <div className="settings-page w-full min-w-0 max-w-[1240px] space-y-4 pb-8">
      {/* PAGE HEADER */}

      <header className="settings-page-header">
        <h1 className="settings-page-title">{titles[tab] || 'Settings'}</h1>

        <p className="mt-1 text-sm leading-6 text-slate-600">
          {descriptions[tab]}
        </p>
      </header>

      {/* SETTINGS NAVIGATION REMAINS IN PROFILE DROPDOWN */}

      {!owner && tab === 'workspace' && (
        <Notice>
          Your workspace owner manages workspace details and team access.
        </Notice>
      )}

      {/* ACCOUNT SETTINGS */}

      {tab === 'account' && (
        <div className="settings-account-grid grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <AccountPanel />

          <section
            aria-labelledby="active-sessions-heading"
            className="settings-card settings-sessions min-w-0 rounded-xl border border-slate-200 bg-white p-4"
          >
            <header className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <Laptop2 size={19} aria-hidden="true" />
              </span>

              <div>
                <h2
                  id="active-sessions-heading"
                  className="text-lg font-semibold text-[#0A1A2F]"
                >
                  Signed-in devices
                </h2>

                <p className="mt-1 text-sm leading-5 text-slate-500">
                  Manage devices with access to your account.
                </p>
              </div>
            </header>

            <QueryState query={sessions}>
              <div className="mt-4 divide-y divide-slate-100">
                {sessions.data?.data.map((session) => (
                  <div
                    key={session.id}
                    className={`flex flex-wrap items-center justify-between gap-3 py-3 ${
                      session.current ? 'rounded-lg bg-blue-50/50 px-3' : ''
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <ShieldCheck
                        size={20}
                        className={`shrink-0 ${
                          session.current ? 'text-blue-600' : 'text-slate-400'
                        }`}
                        aria-hidden="true"
                      />

                      <div className="min-w-0">
                        <p className="break-words text-sm font-semibold text-slate-900">
                          {session.label}
                        </p>

                        <p className="mt-1 text-xs leading-5 text-slate-500">
                          Last active{' '}
                          {new Date(session.lastSeenAt).toLocaleString()}
                        </p>
                      </div>
                    </div>

                    {session.current ? (
                      <span className="rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                        Current
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={command.pending}
                        className={outlinedButton}
                        onClick={() => {
                          command.clear()
                          setSessionError('')
                          setSessionTargets([session.id])
                        }}
                      >
                        Sign out device
                      </button>
                    )}
                  </div>
                ))}

                {sessions.data?.data.length === 0 && (
                  <p className="py-4 text-sm text-slate-500">
                    No signed-in devices found.
                  </p>
                )}
              </div>

              <div className="mt-4 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  className={outlinedButton}
                  disabled={
                    command.pending ||
                    !sessions.data?.data.some((session) => !session.current)
                  }
                  onClick={() => {
                    command.clear()
                    setSessionError('')
                    setSessionTargets(
                      (sessions.data?.data ?? [])
                        .filter((session) => !session.current)
                        .map((session) => session.id),
                    )
                  }}
                >
                  Sign out other sessions
                </button>
              </div>
            </QueryState>
          </section>
        </div>
      )}

      {/* NOTIFICATIONS */}

      {tab === 'notifications' && (
        <section id="daily-digest" aria-label="Email notifications">
          <DigestPreview workspaceId={id} />
        </section>
      )}

      {/* BILLING & USAGE */}

      {tab === 'billing' && <BillingPage embedded />}

      {/* PRIVACY */}

      {tab === 'privacy' && (
        <div className="settings-workspace-grid space-y-3">
          <section className="settings-card">
            <h2>Legal documents</h2>
            <p className="mt-2 text-sm text-slate-600">
              These policies are drafts pending final approval.
            </p>
            <Link to="/privacy" className="settings-document-link">
              <ShieldCheck size={19} aria-hidden="true" />
              <span className="settings-row-copy">Privacy Policy</span>
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
            <div className="border-t border-slate-200" />
            <Link to="/terms" className="settings-document-link">
              <FileText size={19} aria-hidden="true" />
              <span className="settings-row-copy">Terms of Service</span>
              <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </section>
          <section className="settings-card">
            <h2>Data retention</h2>
            <p className="mt-2 text-sm text-slate-600">
              Workspace deletion requests have a minimum 30-day retention period
              before final cleanup review. Final policies and legal obligations
              require approval before publication.
            </p>
          </section>
        </div>
      )}

      {/* WORKSPACE SETTINGS */}

      {tab === 'workspace' && owner && (
        <div className="settings-workspace-grid w-full space-y-3">
          <section
            aria-labelledby="workspace-details-heading"
            className="settings-card rounded-xl border border-slate-200 bg-white p-4"
          >
            <h2 id="workspace-details-heading">Workspace details</h2>
            {workspace.data && (
              <BrandImageEditor
                key={id}
                path={logoPath(id)}
                name={workspace.data.workspace.name}
                square
                disabled={!writable}
              />
            )}
            {workspace.data && !writable && (
              <p className="mt-3 text-sm text-slate-600">
                Workspace editing is unavailable in read-only mode.
              </p>
            )}
            <QueryState query={workspace}>
              {workspace.data && (
                <form
                  key={workspace.data.workspace.version}
                  className="mt-3"
                  onSubmit={async (event) => {
                    event.preventDefault()

                    if (!writable) return
                    if (
                      await command.run(
                        `workspaces/${id}`,
                        {
                          name: workspaceName,
                          timezone,
                          expectedVersion: workspace.data!.workspace.version,
                        },
                        'PATCH',
                      )
                    ) {
                      await workspace.refetch()
                      setWorkspaceDraft(null)
                      setMessage('Workspace preferences saved.')
                    }
                  }}
                >
                  <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
                    <label className="block min-w-0 text-sm font-medium text-[#0A1A2F]">
                      Workspace name
                      <input
                        name="name"
                        required
                        value={workspaceName}
                        disabled={!writable || command.pending}
                        onChange={(event) =>
                          setWorkspaceDraft({
                            name: event.target.value,
                            timezone,
                          })
                        }
                        className={inputClass}
                        autoComplete="organization"
                      />
                    </label>

                    <label className="block min-w-0 text-sm font-medium text-[#0A1A2F]">
                      Default timezone
                      <input
                        name="timezone"
                        required
                        value={timezone}
                        disabled={!writable || command.pending}
                        list="workspace-timezones"
                        onChange={(event) =>
                          setWorkspaceDraft({
                            name: workspaceName,
                            timezone: event.target.value,
                          })
                        }
                        className={inputClass}
                        spellCheck={false}
                        aria-describedby="workspace-timezone-help"
                      />
                      <datalist id="workspace-timezones">
                        {Array.from(
                          new Set([
                            workspace.data.workspace.timezone,
                            'UTC',
                            ...(Intl.supportedValuesOf?.('timeZone') ?? []),
                          ]),
                        ).map((zone) => (
                          <option key={zone} value={zone} />
                        ))}
                      </datalist>
                      <span
                        id="workspace-timezone-help"
                        className="mt-1 block text-xs font-normal leading-5 text-slate-500"
                      >
                        For project dates and scheduled updates.
                      </span>
                    </label>

                    <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
                      {workspaceDraft && (
                        <button
                          type="button"
                          className={outlinedButton}
                          disabled={command.pending}
                          onClick={() => {
                            setWorkspaceDraft(null)
                            command.clear()
                          }}
                        >
                          Cancel
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={
                          !writable ||
                          command.pending ||
                          !workspaceName.trim() ||
                          !timezone.trim() ||
                          (workspaceName === workspace.data.workspace.name &&
                            timezone === workspace.data.workspace.timezone)
                        }
                        className={primaryButton}
                      >
                        {command.pending ? 'Saving…' : 'Save changes'}
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </QueryState>
            {!deletion && <ErrorNotice error={command.error} />}
            {!deletion && message === 'Workspace preferences saved.' && (
              <Notice tone="success">{message}</Notice>
            )}
          </section>

          {/* Ownership management */}

          <section
            aria-labelledby="transfer-heading"
            className="settings-card rounded-xl border border-slate-200 bg-white p-4"
          >
            <div className="flex items-start gap-3 pb-2">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <UsersRound size={19} aria-hidden="true" />
              </span>

              <div className="min-w-0">
                <h2
                  id="transfer-heading"
                  className="text-base font-semibold text-[#0A1A2F]"
                >
                  Workspace ownership
                </h2>

                <p className="mt-1 text-sm leading-5 text-slate-500">
                  Manage who owns this workspace.
                </p>
              </div>
            </div>

            <div className="pt-2">
              <OwnershipPanel />
            </div>
          </section>

          <section className="settings-card settings-danger">
            <h2>Danger zone</h2>
            <div className="settings-row">
              <div className="settings-row-copy">
                <h3>Delete workspace</h3>
                <p className="text-sm text-slate-600">
                  Request deletion with a minimum 30-day retention period.
                </p>
              </div>
              <button
                type="button"
                className="secondary-button text-red-700"
                disabled={!workspace.data || command.pending}
                onClick={() => {
                  command.clear()
                  setDeletion(true)
                }}
              >
                Request workspace deletion
              </button>
            </div>
          </section>
        </div>
      )}

      {/* MESSAGES */}

      {tab !== 'workspace' && <ErrorNotice error={command.error} />}

      {message && message !== 'Workspace preferences saved.' && (
        <Notice tone="success">{message}</Notice>
      )}

      <ConfirmDialog
        danger
        open={sessionTargets.length > 0}
        title="Sign out devices?"
        description={
          <>
            <p>
              {sessionTargets.length === 1
                ? 'The selected device'
                : `${sessionTargets.length} selected devices`}{' '}
              will lose access. This device stays signed in.
            </p>
            <ErrorNotice error={sessionError || command.error} />
          </>
        }
        confirmLabel="Sign out"
        pending={command.pending || signingOut}
        onCancel={() => setSessionTargets([])}
        onConfirm={() =>
          void (async () => {
            if (signingOut) return
            setSigningOut(true)
            const failed: string[] = []
            for (const target of sessionTargets) {
              if (
                !(await command.run(
                  `me/sessions/${target}`,
                  undefined,
                  'DELETE',
                ))
              )
                failed.push(target)
            }
            setSessionTargets(failed)
            setSessionError(
              failed.length
                ? 'Some devices could not be signed out. Please try again.'
                : '',
            )
            if (!failed.length) setMessage('Selected devices signed out.')
            setSigningOut(false)
            void sessions.refetch()
          })()
        }
      />

      {deletion && (
        <Modal
          title="Request workspace deletion"
          className="settings-form-dialog"
          pending={command.pending}
          onClose={() => {
            setDeletion(false)
            setPassword('')
            setConfirmation('')
            command.clear()
          }}
        >
          <p className="mb-3 text-sm text-slate-600">
            Access becomes read-only and client sessions are revoked
            immediately. Export approved content and end any paid subscription
            first. Final cleanup requires retention review.
          </p>
          <form
            className="stack-form"
            onSubmit={async (event) => {
              event.preventDefault()
              if (!password || confirmation !== workspace.data?.workspace.name)
                return
              const result = await command.run<{ deleteAfter: string }>(
                `workspaces/${id}/deletion-request`,
                { currentPassword: password, confirmation },
              )
              if (result) {
                setMessage(
                  `Deletion request recorded. Retention review is due after ${new Date(
                    result.deleteAfter,
                  ).toLocaleDateString()}.`,
                )
                setDeletion(false)
                setPassword('')
                setConfirmation('')
                void workspace.refetch()
              }
            }}
          >
            <Field label="Current password">
              <input
                required
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </Field>
            <Field label="Type the workspace name">
              <input
                required
                placeholder={workspace.data?.workspace.name}
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
              />
            </Field>
            <ErrorNotice error={command.error} />
            <div className="modal-actions">
              <button
                type="button"
                className={outlinedButton}
                disabled={command.pending}
                onClick={() => {
                  setDeletion(false)
                  setPassword('')
                  setConfirmation('')
                  command.clear()
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="settings-danger-button"
                disabled={
                  command.pending ||
                  !password ||
                  confirmation !== workspace.data?.workspace.name
                }
              >
                Request deletion
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
