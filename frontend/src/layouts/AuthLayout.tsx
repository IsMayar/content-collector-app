import { Brand } from '@/shared/components/Brand'
import { CheckCircle2, Files, Users } from 'lucide-react'
import { Link, Outlet, useLocation } from 'react-router'

type Story = { title: string; description: string }

const defaultStory: Story = {
  title: 'Everything you need, in one place.',
  description:
    'Collect the right content, collaborate with clients, and keep every project moving.',
}

const stories: Record<string, Story> = {
  '/sign-up': {
    title: 'Start organized. Stay in control.',
    description:
      'Create your workspace, invite your clients, and keep every content request in one place.',
  },
  '/forgot-password': {
    title: 'Pick up where you left off.',
    description:
      'Securely recover access to your workspace and continue your projects.',
  },
  '/verify-email': {
    title: 'One quick step to get started.',
    description:
      'Verify your address to protect your account and keep your workspace secure.',
  },
  '/reset-password': {
    title: 'A secure fresh start.',
    description:
      'Choose a new password and return to your projects with confidence.',
  },
  '/team-invite': {
    title: 'Better work, together.',
    description:
      'Join your teammates and manage content requests in one shared workspace.',
  },
}

export function AuthLayout() {
  const { pathname } = useLocation()
  const path = pathname.toLowerCase().replace(/\/+$/, '') || '/'
  const story = stories[path] ?? defaultStory

  return (
    <div className="min-h-dvh bg-white text-[#0A1A2F]">
      <a
        href="#main-content"
        className="sr-only fixed left-4 top-4 z-50 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-blue-700 shadow-lg focus:not-sr-only"
      >
        Skip to content
      </a>

      <div className="grid min-h-dvh grid-cols-1 lg:grid-cols-2">
        <aside
          aria-label="About Content Collector"
          className="relative hidden min-h-dvh min-w-0 flex-col overflow-hidden bg-[#0A1A2F] px-10 py-9 text-white lg:flex xl:px-16 xl:py-12"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-40 -top-48 h-[540px] w-[540px] rounded-full bg-[#2563EB]/20 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-60 -left-48 h-[520px] w-[520px] rounded-full bg-cyan-400/10 blur-3xl"
          />

          <div className="relative shrink-0 [&_a]:text-white! [&_p]:text-white! [&_span]:text-white! [&_strong]:text-white! [&_small]:text-slate-200!">
            <Brand />
          </div>

          <div className="relative flex flex-1 flex-col justify-center py-14">
            <div className="max-w-[510px]">
              <p className="mb-5 text-xs font-semibold tracking-[0.16em] text-cyan-300 uppercase">
                A simpler way to collect content
              </p>
              <p className="m-0 text-[38px]! leading-[1.14]! font-semibold! tracking-[-0.035em] text-white! xl:text-[46px]!">
                {story.title}
              </p>
              <p className="mt-5 max-w-[440px] text-[16px]! leading-7 text-slate-300!">
                {story.description}
              </p>

              <div className="mt-10 max-w-[430px] rounded-2xl border border-white/15 bg-white/[0.07] p-5 backdrop-blur-sm">
                <p className="mb-4 text-sm font-semibold text-white">
                  One clear workflow
                </p>
                <div className="grid grid-cols-3 gap-3">
                  <div className="flex min-w-0 flex-col gap-2 text-sm text-slate-200">
                    <Files
                      size={20}
                      className="text-cyan-300"
                      aria-hidden="true"
                    />
                    <span>Collect</span>
                  </div>
                  <div className="flex min-w-0 flex-col gap-2 text-sm text-slate-200">
                    <Users
                      size={20}
                      className="text-cyan-300"
                      aria-hidden="true"
                    />
                    <span>Collaborate</span>
                  </div>
                  <div className="flex min-w-0 flex-col gap-2 text-sm text-slate-200">
                    <CheckCircle2
                      size={20}
                      className="text-cyan-300"
                      aria-hidden="true"
                    />
                    <span>Approve</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <p className="relative m-0 text-xs text-slate-400">
            Content Collector by AYAANTRIX Technologies
          </p>
        </aside>

        <div className="flex min-h-dvh min-w-0 flex-col bg-white">
          <header className="border-b border-slate-200 bg-[#0A1A2F] px-5 py-4 text-white lg:hidden [&_a]:text-white! [&_p]:text-white! [&_span]:text-white! [&_strong]:text-white! [&_small]:text-slate-200!">
            <Brand />
          </header>

          <main
            id="main-content"
            tabIndex={-1}
            className="flex w-full flex-1 items-center justify-center px-6 py-12 sm:px-10 lg:px-12 lg:py-10 2xl:px-20"
          >
            <div className="w-full max-w-[420px]">
              <Outlet />
            </div>
          </main>

          <footer className="w-full px-5 pb-6 pt-2 sm:px-8 lg:px-10">
            <nav
              aria-label="Help and legal navigation"
              className="mx-auto flex max-w-[440px] flex-wrap items-center justify-center gap-x-5 gap-y-2 text-center text-[12px] leading-5"
            >
              <Link
                to="/about"
                className="text-slate-500 hover:text-blue-700 hover:underline"
              >
                Help
              </Link>
              <Link
                to="/"
                className="text-slate-500 hover:text-blue-700 hover:underline"
              >
                Home
              </Link>
              <Link
                to="/privacy"
                className="text-slate-500 hover:text-blue-700 hover:underline"
              >
                Privacy
              </Link>
              <Link
                to="/terms"
                className="text-slate-500 hover:text-blue-700 hover:underline"
              >
                Terms
              </Link>
            </nav>
          </footer>
        </div>
      </div>
    </div>
  )
}
