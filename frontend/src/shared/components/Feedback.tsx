import './DialogStyle.css'
import { env } from '@/config/env'
import {
  Check,
  CircleCheck,
  CircleAlert,
  Info,
  X,
  FolderOpen,
  LoaderCircle,
  TriangleAlert,
} from 'lucide-react'
import type { ReactNode } from 'react'
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'

export function MockIndicator() {
  return env.mocksEnabled ? (
    <aside className="mock-indicator" aria-label="Development environment">
      Development demo · Synthetic data · No emails are sent
    </aside>
  ) : null
}
export function StatePanel({
  kind,
  title,
  description,
  action,
}: {
  kind: 'loading' | 'empty' | 'error' | 'success'
  title: string
  description?: string
  action?: ReactNode
}) {
  const tone =
    kind === 'error'
      ? 'bg-red-50 text-red-700'
      : kind === 'success'
        ? 'bg-emerald-50 text-emerald-700'
        : 'bg-blue-50 text-blue-600'

  return (
    <section
      className="feedback-state mx-auto my-4 w-full max-w-md rounded-xl border border-slate-200 bg-white px-5 py-5 text-center sm:px-6 sm:py-6"
      aria-busy={kind === 'loading'}
      role={kind === 'error' ? 'alert' : 'status'}
    >
      <div
        className={
          'mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-lg ' +
          tone
        }
        aria-hidden="true"
      >
        {kind === 'loading' ? (
          <LoaderCircle className="animate-spin" size={20} />
        ) : kind === 'success' ? (
          <CircleCheck size={20} />
        ) : kind === 'error' ? (
          <TriangleAlert size={20} />
        ) : (
          <FolderOpen size={20} />
        )}
      </div>
      <h2 className="feedback-state-title text-base font-semibold tracking-tight text-[#0A1A2F]">
        {title}
      </h2>
      {description && (
        <p className="mx-auto mt-1.5 max-w-sm text-sm leading-5 text-slate-600">
          {description}
        </p>
      )}
      {kind === 'loading' && (
        <div
          className="mx-auto mt-6 flex max-w-xs flex-col gap-2"
          aria-hidden="true"
        >
          <span className="h-2 animate-pulse rounded-full bg-slate-100" />
          <span className="mx-auto h-2 w-2/3 animate-pulse rounded-full bg-slate-100" />
        </div>
      )}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </section>
  )
}

export function Notice({
  children,
  error = false,
  tone = 'info',
}: {
  children: ReactNode
  error?: boolean
  tone?: 'info' | 'success' | 'warning'
}) {
  const variant = error ? 'error' : tone
  const Icon =
    variant === 'error'
      ? CircleAlert
      : variant === 'success'
        ? CircleCheck
        : variant === 'warning'
          ? TriangleAlert
          : Info
  return (
    <div
      className={`notice feedback-notice notice-${variant}`}
      role={error || variant === 'warning' ? 'alert' : 'status'}
    >
      <Icon className="feedback-notice-icon" size={16} aria-hidden="true" />
      <div className="feedback-notice-content">{children}</div>
    </div>
  )
}
const NotificationContext = createContext<(message: string) => void>(() => {})
export function Notifications({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState('')
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(''), 6000)
    return () => clearTimeout(timer)
  }, [message])
  return (
    <NotificationContext.Provider value={setMessage}>
      {children}
      <div
        className="notification-region"
        aria-live="polite"
        aria-atomic="true"
      >
        {message && (
          <div className="notification">
            <Info
              size={18}
              className="feedback-toast-icon"
              aria-hidden="true"
            />
            <span>{message}</span>
            <button
              aria-label="Dismiss notification"
              onClick={() => setMessage('')}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </NotificationContext.Provider>
  )
}
export const useNotify = () => useContext(NotificationContext)
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  danger = false,
  neutral = false,
  pending,
  onCancel,
  onConfirm,
}: {
  open: boolean
  title: string
  description: ReactNode
  confirmLabel: string
  danger?: boolean
  neutral?: boolean
  pending?: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descriptionId = useId()
  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal()
    else if (!open) dialog.current?.close()
  }, [open])
  return (
    <dialog
      ref={dialog}
      className="feedback-confirm-dialog collector-feedback-dialog"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault()
        if (!pending) onCancel()
      }}
    >
      <header className="feedback-dialog-header">
        <span className="collector-dialog-symbol collector-dialog-warning">
          <TriangleAlert size={32} aria-hidden="true" />
        </span>
        <h2 id={titleId}>{title}</h2>
      </header>
      <div id={descriptionId} className="feedback-dialog-body">
        {description}
      </div>
      <div className="dialog-actions">
        <button
          type="button"
          className="feedback-dialog-secondary"
          disabled={pending}
          onClick={onCancel}
          autoFocus
        >
          Cancel
        </button>
        <button
          type="button"
          className={
            danger
              ? 'feedback-dialog-primary collector-dialog-error-button'
              : neutral
                ? 'feedback-dialog-primary collector-dialog-neutral-button'
                : 'feedback-dialog-primary'
          }
          disabled={pending}
          onClick={onConfirm}
        >
          {pending ? 'Please wait…' : confirmLabel}
        </button>
      </div>
    </dialog>
  )
}

export function FeedbackDialog({
  open,
  title,
  description,
  onClose,
  tone = 'success',
}: {
  open: boolean
  title: string
  description: ReactNode
  onClose: () => void
  tone?: 'success' | 'error'
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descriptionId = useId()
  useEffect(() => {
    const el = dialog.current
    if (open && !el?.open) el?.showModal()
    else if (!open && el?.open) el.close()
  }, [open])
  return (
    <dialog
      ref={dialog}
      className="feedback-confirm-dialog collector-feedback-dialog"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <header className="feedback-dialog-header">
        <span className={`collector-dialog-symbol collector-dialog-${tone}`}>
          {tone === 'success' ? (
            <Check size={38} strokeWidth={3} aria-hidden="true" />
          ) : (
            <X size={38} aria-hidden="true" />
          )}
        </span>
        <h2 id={titleId}>{title}</h2>
      </header>
      <div className="feedback-dialog-body" id={descriptionId}>
        {description}
      </div>
      <div className="dialog-actions">
        <button
          type="button"
          className={`feedback-dialog-primary collector-dialog-${tone}-button`}
          onClick={onClose}
          autoFocus
        >
          OK
        </button>
      </div>
    </dialog>
  )
}
