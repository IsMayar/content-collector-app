import { BrandAvatar } from '@/features/branding/BrandAvatar'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import {
  Bell,
  Building2,
  ChevronDown,
  CreditCard,
  LogOut,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import './ProfileDropdown.css'

const personalLinks = [
  ['account', 'My account', UserRound],
  ['notifications', 'Notifications', Bell],
] as const

const workspaceLinks = [
  ['workspace', 'Workspace settings', Building2],
  ['billing', 'Billing & usage', CreditCard],
] as const

const privacyLink = ['privacy', 'Privacy & data', ShieldCheck] as const

export function ProfileDropdown({
  name,
  email,
  image,
  base,
  onSignOut,
  owner = false,
}: {
  name: string
  email: string
  image?: string | null
  base?: string
  onSignOut: () => void
  owner?: boolean
}) {
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const requested =
    new URLSearchParams(location.search).get('view') || 'account'
  const aliases: Record<string, string> = {
    digest: 'notifications',
    security: 'account',
    usage: 'billing',
    status: 'billing',
  }
  const selectedView =
    location.hash === '#daily-digest' && requested === 'account'
      ? 'notifications'
      : aliases[requested] || requested

  useEffect(() => {
    if (!open) return
    function outside(event: PointerEvent) {
      if (!container.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  function renderLink([view, label, Icon]:
    | (typeof personalLinks)[number]
    | (typeof workspaceLinks)[number]
    | typeof privacyLink) {
    const active =
      location.pathname.endsWith('/settings') && selectedView === view
    return (
      <Link
        key={view}
        className="profile-menu-link"
        aria-label={label}
        aria-current={active ? 'page' : undefined}
        to={(base ?? '') + '/settings?view=' + view}
        onClick={() => setOpen(false)}
      >
        <span className="profile-menu-icon">
          <Icon size={18} aria-hidden="true" />
        </span>
        <span className="profile-menu-link-copy">
          <strong>{label}</strong>
        </span>
      </Link>
    )
  }

  return (
    <div
      className="profile-dropdown"
      ref={container}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.preventDefault()
          event.stopPropagation()
          setOpen(false)
          trigger.current?.focus()
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="profile-trigger"
        aria-expanded={open}
        aria-controls="profile-navigation"
        aria-label={`${name} — Profile and settings`}
        onClick={() => setOpen((value) => !value)}
      >
        <span aria-hidden="true">
          <BrandAvatar name={name} image={image} className="h-9 w-9 text-sm" />
        </span>
        <span className="profile-trigger-name">{name}</span>
        <ChevronDown
          size={16}
          className={
            open ? 'profile-trigger-chevron is-open' : 'profile-trigger-chevron'
          }
          aria-hidden="true"
        />
      </button>
      {open && (
        <div className="profile-popover" id="profile-navigation">
          <div className="profile-identity">
            <BrandAvatar
              name={name}
              image={image}
              className="h-10 w-10 text-sm"
            />
            <div className="profile-identity-copy">
              <strong title={name}>{name}</strong>
              <p title={email}>{email}</p>
            </div>
          </div>
          {base && (
            <nav aria-label="Personal and workspace settings">
              <div className="profile-menu-section">
                <p className="sr-only">Your account</p>
                {personalLinks.map(renderLink)}
              </div>
              {owner && (
                <div className="profile-menu-section">
                  <p className="sr-only">Workspace</p>
                  {workspaceLinks.map(renderLink)}
                </div>
              )}
              <div className="profile-menu-section profile-menu-last">
                {renderLink(privacyLink)}
              </div>
            </nav>
          )}
          <button
            type="button"
            className="profile-logout"
            onClick={() => {
              trigger.current?.focus()
              setOpen(false)
              onSignOut()
            }}
          >
            <LogOut size={18} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      )}
    </div>
  )
}
