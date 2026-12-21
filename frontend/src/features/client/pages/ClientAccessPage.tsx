import { InvitationLogo } from '@/features/branding/InvitationLogo'
import { useEffect, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import {
  ArrowRight,
  ArrowLeft,
  FolderOpen,
  Mail,
  MailCheck,
} from 'lucide-react'

import { pendingDrafts, clearPendingDrafts } from '../hooks/draftAutosave'
import { clientAccessEstablished } from '@/features/client/store/clientAccessSlice'
import { clientApi } from '@/services/api/clientApi'
import { useAppDispatch } from '@/shared/hooks/useAppStore'
import { useCommand } from '@/shared/hooks/useCommand'
import { Notice } from '@/shared/components/Feedback'
import { EligibilityScreen } from '@/shared/components/EligibilityScreen'

export function ClientAccessPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const command = useCommand(true)
  const [eligible, setEligible] = useState(!import.meta.env.PROD)

  const [token, setToken] = useState(
    () => new URLSearchParams(window.location.hash.slice(1)).get('token') || '',
  )

  const [openPreferences, setOpenPreferences] = useState(
    () =>
      new URLSearchParams(window.location.hash.slice(1)).get('preferences') ===
      '1',
  )

  const [showRequestForm, setShowRequestForm] = useState(false)
  const [message, setMessage] = useState('')

  const projectId = new URLSearchParams(location.search).get('projectId') || ''

  const hasInvitation = Boolean(token)
  // Keep the confirmation screen visible until the client explicitly returns.
  const requestMode = !hasInvitation || showRequestForm || Boolean(message)

  // Read incoming invitation fragments and remove them
  // from browser history without consuming the token.
  useEffect(() => {
    if (!location.hash) return

    const params = new URLSearchParams(location.hash.slice(1))
    const nextToken = params.get('token') || ''

    setToken(nextToken)
    setShowRequestForm(false)
    setMessage('')

    if (params.get('preferences') === '1') {
      setOpenPreferences(true)
    }

    navigate(
      {
        pathname: location.pathname,
        search: location.search,
        hash: '',
      },
      { replace: true },
    )
  }, [location.hash, location.pathname, location.search, navigate])

  async function openProject() {
    if (!eligible || !token || command.pending) return

    const hasUnsavedDrafts = [...pendingDrafts.values()].some(
      (draft) => draft.state.dirty,
    )

    if (
      hasUnsavedDrafts &&
      !window.confirm(
        'You have unsaved answers in this tab. Copy them before opening a new session. Continue and discard those local changes?',
      )
    ) {
      return
    }

    const result = await command.run<{ projectId: string }>(
      'client-access/exchange',
      {
        token,
        ...(import.meta.env.PROD ? { eligibilityConfirmed: true } : {}),
      },
    )

    if (!result) return

    clearPendingDrafts()
    setToken('')

    dispatch(clientApi.util.resetApiState())
    dispatch(clientAccessEstablished())

    navigate(
      `/client/projects/${result.projectId}${
        openPreferences ? '?preferences=1' : ''
      }`,
      { replace: true },
    )
  }

  async function requestFreshLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!eligible || command.pending) return

    setMessage('')

    const values = Object.fromEntries(new FormData(event.currentTarget))

    const result = await command.run<{ message: string }>(
      'client-access/request-link',
      {
        ...values,
        ...(import.meta.env.PROD ? { eligibilityConfirmed: true } : {}),
      },
    )

    if (result) {
      setMessage(result.message)
      setShowRequestForm(false)
    }
  }

  function returnToInvitation() {
    command.clear()
    setShowRequestForm(false)
    setMessage('')
  }

  if (!eligible)
    return (
      <div className="client-invitation-shell">
        <section className="client-invitation-card">
          <EligibilityScreen onEligible={() => setEligible(true)} />
        </section>
      </div>
    )

  return (
    <div className="client-invitation-shell">
      <section
        className="client-invitation-card"
        aria-labelledby="client-access-heading"
      >
        <div className="client-invitation-icon" aria-hidden="true">
          {message ? (
            <MailCheck size={22} />
          ) : requestMode ? (
            <Mail size={22} />
          ) : (
            <FolderOpen size={22} />
          )}
        </div>
        {!requestMode && <InvitationLogo token={token} />}
        <header>
          <h1 id="client-access-heading">
            {message
              ? 'Check your inbox'
              : requestMode
                ? 'Request a project link'
                : "You're invited to a project"}
          </h1>
          <p role={message ? 'status' : undefined}>
            {message
              ? message
              : requestMode
                ? 'Use the email address from your original invitation.'
                : 'Share content and files with your project team.'}
          </p>
        </header>

        {command.error && <Notice error>{command.error}</Notice>}

        {!requestMode && (
          <>
            <button
              type="button"
              className="client-invitation-primary"
              disabled={command.pending}
              onClick={() => void openProject()}
            >
              {command.pending ? (
                'Opening project...'
              ) : (
                <>
                  Open my project <ArrowRight size={16} aria-hidden="true" />
                </>
              )}
            </button>
            <button
              type="button"
              className="client-invitation-link"
              disabled={command.pending}
              onClick={() => {
                command.clear()
                setShowRequestForm(true)
              }}
            >
              Need a new invitation link?
            </button>
          </>
        )}

        {requestMode && !message && (
          <form
            className="client-invitation-form"
            onSubmit={(event) => void requestFreshLink(event)}
            aria-busy={command.pending}
          >
            <label htmlFor="client-access-email">Email address</label>
            <input
              id="client-access-email"
              type="email"
              name="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              disabled={command.pending}
            />
            {projectId ? (
              <input type="hidden" name="projectId" value={projectId} />
            ) : (
              <>
                <label htmlFor="client-access-project">Project ID</label>
                <input
                  id="client-access-project"
                  name="projectId"
                  type="text"
                  required
                  placeholder="Enter your project ID"
                  aria-describedby="client-project-hint"
                  disabled={command.pending}
                />
                <small id="client-project-hint">
                  Available in your original invitation.
                </small>
              </>
            )}
            <button
              type="submit"
              className="client-invitation-primary"
              disabled={command.pending}
            >
              {command.pending ? 'Sending request...' : 'Request invitation'}
            </button>
          </form>
        )}

        {message && (
          <button
            type="button"
            className="client-invitation-link"
            onClick={() => {
              command.clear()
              setMessage('')
              setShowRequestForm(true)
            }}
          >
            Request another link
          </button>
        )}

        {requestMode && hasInvitation && (
          <button
            type="button"
            className="client-invitation-link"
            disabled={command.pending}
            onClick={returnToInvitation}
          >
            <ArrowLeft size={14} aria-hidden="true" /> Back to invitation
          </button>
        )}
      </section>
    </div>
  )
}
