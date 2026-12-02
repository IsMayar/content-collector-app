import { BrandImageEditor } from '@/features/branding/BrandImageEditor'
import { ownPhotoPath } from '@/features/branding/brandImageApi'
import { authApi } from '@/features/auth/api/authApi'
import { identityReceived } from '@/features/auth/store/authSlice'
import { endLocalSession } from '@/features/auth/store/session'
import { Notice } from '@/shared/components/Feedback'
import { ErrorNotice } from '@/shared/components/ProductUI'
import { useAppDispatch } from '@/shared/hooks/useAppStore'
import { useCommand } from '@/shared/hooks/useCommand'
import { useWorkspace } from '@/shared/hooks/useWorkspace'
import { ArrowUpRight, LockKeyhole } from 'lucide-react'
import { Modal } from '@/shared/components/Modal'
import { useState } from 'react'
import { Link } from 'react-router'

const inputClass =
  'mt-1.5 h-10 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15'

const buttonClass =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600'

const primaryClass =
  'inline-flex min-h-10 items-center justify-center rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50'

export function AccountPanel() {
  const { user } = useWorkspace()
  const command = useCommand()
  const dispatch = useAppDispatch()
  const [message, setMessage] = useState('')
  const passwordCommand = useCommand()
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [passwordError, setPasswordError] = useState('')
  const [nameDraft, setNameDraft] = useState<string | null>(null)
  const name = nameDraft ?? user?.displayName ?? ''

  function closePassword() {
    setPasswordOpen(false)
    setShowPassword(false)
    setPasswordError('')
    passwordCommand.clear()
  }

  return (
    <>
      <section
        aria-labelledby="account-profile"
        className="settings-card min-w-0 rounded-xl border border-slate-200 bg-white p-4"
      >
        <h2 id="account-profile">Profile</h2>
        {user && (
          <BrandImageEditor path={ownPhotoPath} name={user.displayName} />
        )}

        {user && (
          <form
            className="mt-4 border-t border-slate-200 pt-4"
            onSubmit={async (event) => {
              event.preventDefault()
              const fields = new FormData(event.currentTarget)

              if (
                await command.run(
                  'me/profile',
                  { displayName: fields.get('name') },
                  'PATCH',
                )
              ) {
                try {
                  const result = await dispatch(
                    authApi.endpoints.me.initiate(undefined, {
                      forceRefetch: true,
                      subscribe: false,
                    }),
                  ).unwrap()
                  dispatch(identityReceived(result))
                  setNameDraft(null)
                  setMessage('Profile saved.')
                } catch {
                  setMessage(
                    'Profile saved. Reload your account to refresh its details.',
                  )
                }
              }
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-medium text-slate-800">
                Full name
                <input
                  name="name"
                  required
                  maxLength={100}
                  value={name}
                  onChange={(event) => setNameDraft(event.target.value)}
                  className={inputClass}
                />
              </label>

              <div className="text-sm font-medium text-slate-800">
                Email address
                <p className="mt-2 break-all font-normal text-slate-700">
                  {user.email}
                </p>
                <span
                  className={
                    user.verified ? 'text-emerald-700' : 'text-amber-700'
                  }
                >
                  {user.verified ? 'Verified' : 'Unverified'}
                </span>
              </div>
            </div>

            <div className="mt-3 flex justify-end gap-2">
              {nameDraft !== null && name !== user.displayName && (
                <button
                  type="button"
                  className={buttonClass}
                  disabled={command.pending}
                  onClick={() => {
                    setNameDraft(null)
                    setMessage('')
                    command.clear()
                  }}
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                className={primaryClass}
                disabled={
                  command.pending || !name.trim() || name === user.displayName
                }
              >
                Save profile
              </button>
            </div>
          </form>
        )}

        <ErrorNotice error={command.error} />
        {message && <Notice tone="success">{message}</Notice>}
      </section>

      <section className="settings-card">
        <h2>Security</h2>
        <div className="settings-row">
          <LockKeyhole size={20} aria-hidden="true" />
          <div className="settings-row-copy">
            <h3>Password</h3>
            <p className="text-sm text-slate-500">
              Changing your password signs you out on all devices.
            </p>
          </div>
          <button
            type="button"
            className={buttonClass}
            onClick={() => setPasswordOpen(true)}
          >
            Change password
          </button>
        </div>
        <Link to="/forgot-password" className="text-link text-sm">
          Reset forgotten password
          <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
      </section>

      {passwordOpen && (
        <Modal
          title="Change password"
          className="settings-form-dialog"
          pending={passwordCommand.pending}
          onClose={closePassword}
        >
          <form
            className="stack-form"
            onSubmit={async (event) => {
              event.preventDefault()
              const fields = new FormData(event.currentTarget)
              if (fields.get('next') !== fields.get('confirmation')) {
                setPasswordError('The new passwords do not match.')
                return
              }
              setPasswordError('')
              if (
                await passwordCommand.run('me/password', {
                  currentPassword: fields.get('current'),
                  newPassword: fields.get('next'),
                })
              ) {
                closePassword()
                dispatch(endLocalSession())
              }
            }}
          >
            <p className="text-sm text-slate-600">
              You will need to sign in again on all devices.
            </p>
            <label className="text-sm font-medium">
              Current password
              <input
                required
                name="current"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                className={inputClass}
              />
            </label>
            <label className="text-sm font-medium">
              New password
              <input
                required
                name="next"
                type={showPassword ? 'text' : 'password'}
                minLength={12}
                maxLength={128}
                autoComplete="new-password"
                className={inputClass}
              />
            </label>
            <label className="text-sm font-medium">
              Confirm new password
              <input
                required
                name="confirmation"
                type={showPassword ? 'text' : 'password'}
                minLength={12}
                maxLength={128}
                autoComplete="new-password"
                className={inputClass}
              />
            </label>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-500">12–128 characters</span>
              <button
                type="button"
                className="text-link text-sm"
                onClick={() => setShowPassword((value) => !value)}
              >
                {showPassword ? 'Hide passwords' : 'Show passwords'}
              </button>
            </div>
            <ErrorNotice error={passwordError || passwordCommand.error} />
            <div className="modal-actions">
              <button
                type="button"
                className={buttonClass}
                disabled={passwordCommand.pending}
                onClick={closePassword}
              >
                Cancel
              </button>
              <button
                type="submit"
                className={primaryClass}
                disabled={passwordCommand.pending}
              >
                Update password
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}
