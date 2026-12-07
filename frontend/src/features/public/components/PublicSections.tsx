import { ArrowRight, CheckCircle2, FileText } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useAppSelector } from '@/shared/hooks/useAppStore'

export const publicWidth =
  'mx-auto w-full max-w-[1280px] px-5 sm:px-8 lg:px-10'

export const primaryAction =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600'

export const secondaryAction =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition-colors hover:border-blue-500 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600'

export function StartLink() {
  const authenticated = useAppSelector(
    (state) => state.auth.status === 'authenticated',
  )

  return (
    <Link to={authenticated ? '/app' : '/sign-up'} className={primaryAction}>
      {authenticated ? 'Open workspace' : 'Get started free'}
      <ArrowRight size={16} aria-hidden="true" />
    </Link>
  )
}

export function PageHeading({
  title,
  description,
}: {
  title: string
  description: string
}) {
  return (
    <header className="mx-auto max-w-3xl text-center">
      <h1 className="text-4xl font-bold leading-tight tracking-tight text-[#0A1A2F] sm:text-5xl">
        {title}
      </h1>
      <p className="mx-auto mt-4 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg">
        {description}
      </p>
    </header>
  )
}

export function PublicCallToAction({
  title,
  description,
}: {
  title: string
  description: string
}) {
  return (
    <section className={publicWidth + ' py-10 sm:py-14'}>
      <div className="flex flex-col items-start justify-between gap-5 rounded-2xl bg-blue-50 px-6 py-8 md:flex-row md:items-center sm:px-9">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-[#0A1A2F]">
            {title}
          </h2>
          <p className="mt-2 text-base leading-6 text-slate-600">
            {description}
          </p>
        </div>
        <StartLink />
      </div>
    </section>
  )
}

export function ExampleFrame({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
        <span className="text-sm font-semibold text-[#0A1A2F]">{title}</span>
        <span className="text-xs text-slate-600">Example</span>
      </div>
      <div className="p-4">{children}</div>
    </div>
  )
}

export function ExampleChecklist() {
  return (
    <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
      {['Company overview', 'Services and features', 'Team details', 'Project images'].map(
        (item, index) => {
          const Icon = index < 2 ? CheckCircle2 : FileText
          return (
            <div
              key={item}
              className="flex items-center gap-2 px-3 py-3 text-sm"
            >
              <Icon
                size={16}
                aria-hidden="true"
                className={index < 2 ? 'text-emerald-700' : 'text-slate-500'}
              />
              <span className="min-w-0 flex-1">{item}</span>
              <span className="text-xs text-slate-600">
                {index < 2 ? 'Submitted' : 'To do'}
              </span>
            </div>
          )
        },
      )}
    </div>
  )
}
