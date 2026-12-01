import {
  Check,
  CheckCircle2,
  ChevronRight,
  FileText,
  Image,
  Users,
  ArrowRight,
  Clock3,
  FolderCheck,
  LayoutTemplate,
} from 'lucide-react'
import { Link } from 'react-router'

const previewQuestions = [
  {
    label: 'Main headline',
    Icon: CheckCircle2,
    done: true,
  },
  {
    label: 'Short introduction',
    Icon: CheckCircle2,
    done: true,
  },
  {
    label: 'Hero photo',
    Icon: Image,
    done: false,
  },
  {
    label: 'Contact details',
    Icon: FileText,
    done: false,
  },
]

const benefits = [
  'Website-specific checklists',
  'Private client access',
  'Review and export',
]

const valueCards = [
  {
    title: 'Ask for everything once',
    description:
      'Use ready-made website templates or organize questions for copy, images, logos, and business details.',
    Icon: LayoutTemplate,
  },
  {
    title: 'Know what is missing',
    description:
      'Give clients one private checklist, track progress, and send email reminders when delivery is configured.',
    Icon: Clock3,
  },
  {
    title: 'Approve content with confidence',
    description:
      'Review answers, request corrections, and export approved content for the next stage of your website project.',
    Icon: FolderCheck,
  },
] as const

const workflowSteps = [
  {
    number: '01',
    title: 'Create a content request',
    description: 'Choose a website template and customize the questions.',
  },
  {
    number: '02',
    title: 'Invite your client',
    description: 'Clients submit website information and files privately.',
  },
  {
    number: '03',
    title: 'Review and export',
    description: 'Approve what is ready and download organized content.',
  },
] as const

export function LandingPage() {
  return (
    <div className="min-w-0 bg-white">
      <section
        aria-labelledby="landing-hero-title"
        className="relative isolate overflow-hidden bg-gradient-to-br from-white via-white to-blue-50/80"
      >
        {/* Decorative backgrounds */}

        <div
          className="pointer-events-none absolute -right-40 top-12 -z-10 h-[440px] w-[440px] rounded-full bg-blue-100/40 blur-3xl"
          aria-hidden="true"
        />

        <div
          className="pointer-events-none absolute -bottom-48 -left-44 -z-10 h-[360px] w-[480px] rounded-full bg-sky-100/50 blur-3xl"
          aria-hidden="true"
        />

        <div className="mx-auto grid w-full max-w-7xl grid-cols-1 items-center gap-10 px-5 py-14 sm:px-8 sm:py-16 lg:grid-cols-2 lg:gap-12 lg:px-10 lg:py-20 xl:gap-16">
          {/* HERO CONTENT */}

          <div className="min-w-0">
            <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 sm:text-sm">
              <Users size={16} className="shrink-0" aria-hidden="true" />

              <span>For freelance web designers and agencies</span>
            </div>

            <h1
              id="landing-hero-title"
              className="mt-7 max-w-[650px] text-[38px] font-bold leading-[1.12] tracking-[-0.04em] text-[#0A1A2F] sm:text-[48px] lg:text-[52px] xl:text-[58px]"
            >
              Collect website content without chasing clients.
            </h1>

            <p className="mt-6 max-w-[570px] text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
              Collect website copy, logos, images, and business information in
              one organized place. Give clients a clear checklist, review their
              submissions, and keep website projects moving.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/sign-up"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                Get started free
                <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <Link
                to="/how-it-works"
                className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:border-blue-300 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                See how it works
              </Link>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Free plan available. No credit card required.
            </p>

            <ul className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
              {benefits.map((benefit) => (
                <li
                  key={benefit}
                  className="flex items-center gap-2 text-sm text-slate-700"
                >
                  <Check
                    size={17}
                    strokeWidth={2.5}
                    className="shrink-0 text-emerald-600"
                    aria-hidden="true"
                  />

                  <span>{benefit}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* ILLUSTRATIVE PROJECT PREVIEW */}

          <div
            aria-label="Illustrative project content preview"
            className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_18px_50px_-25px_rgba(15,23,42,0.25)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-5 py-5 sm:px-6">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
                  Example project
                </p>

                <h2 className="mt-1 text-base font-semibold text-[#0A1A2F]">
                  Local business website
                </h2>
              </div>

              <span className="inline-flex shrink-0 items-center rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                In progress
              </span>
            </div>

            <div className="p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-[#0A1A2F]">Home</h3>

                <span className="text-xs font-medium text-slate-500 sm:text-sm">
                  2 of 4 submitted
                </span>
              </div>

              <div
                className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100"
                role="progressbar"
                aria-label="Example project submission progress"
                aria-valuemin={0}
                aria-valuemax={4}
                aria-valuenow={2}
              >
                <div className="h-full w-1/2 rounded-full bg-blue-600" />
              </div>

              <div className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white">
                {previewQuestions.map(({ label, Icon, done }, index) => (
                  <div
                    key={label}
                    className={`flex min-w-0 items-center gap-3 px-4 py-4 ${
                      index > 0 ? 'border-t border-slate-100' : ''
                    }`}
                  >
                    <Icon
                      size={19}
                      className={`shrink-0 ${
                        done ? 'text-emerald-600' : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />

                    <span className="min-w-0 flex-1 text-sm font-medium leading-5 text-slate-800">
                      {label}
                    </span>

                    <span
                      className={`shrink-0 text-xs font-medium sm:text-sm ${
                        done ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    >
                      {done ? 'Submitted' : 'To do'}
                    </span>

                    <ChevronRight
                      size={16}
                      className="shrink-0 text-slate-400"
                      aria-hidden="true"
                    />
                  </div>
                ))}
              </div>

              <p className="mt-4 text-xs text-slate-400">
                Illustrative product preview
              </p>
            </div>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="landing-benefits"
        className="border-t border-slate-100 bg-white"
      >
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:px-10 lg:py-20">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-blue-700">
            Built for website projects
          </p>
          <h2
            id="landing-benefits"
            className="mt-3 max-w-2xl text-[28px] font-bold leading-tight tracking-tight text-[#0A1A2F] sm:text-[36px]"
          >
            Everything you need to collect website content.
          </h2>
          <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600">
            No more searching through email threads, scattered files, or
            outdated website copy.
          </p>
          <div className="mt-9 grid gap-5 md:grid-cols-3">
            {valueCards.map(({ title, description, Icon }) => (
              <article
                key={title}
                className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                  <Icon size={22} aria-hidden="true" />
                </span>
                <h3 className="mt-5 text-lg font-semibold text-[#0A1A2F]">
                  {title}
                </h3>
                <p className="mt-3 text-sm leading-6 text-slate-600">
                  {description}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="landing-workflow" className="bg-[#F8FAFC]">
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:px-10 lg:py-20">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-blue-700">
            How it works
          </p>
          <h2
            id="landing-workflow"
            className="mt-3 max-w-2xl text-[28px] font-bold leading-tight tracking-tight text-[#0A1A2F] sm:text-[36px]"
          >
            From content request to website-ready handoff.
          </h2>
          <ol className="mt-9 grid gap-4 md:grid-cols-3">
            {workflowSteps.map(({ number, title, description }) => (
              <li
                key={number}
                className="rounded-xl border border-slate-200 bg-white p-6"
              >
                <span className="text-sm font-bold text-blue-700">
                  {number}
                </span>
                <h3 className="mt-4 text-lg font-semibold text-[#0A1A2F]">
                  {title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  {description}
                </p>
              </li>
            ))}
          </ol>
          <Link
            to="/how-it-works"
            className="mt-7 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-blue-700 hover:text-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            Explore the full workflow
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </section>

      <section aria-labelledby="landing-audience" className="bg-white">
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:px-10 lg:py-20">
          <h2
            id="landing-audience"
            className="max-w-2xl text-[28px] font-bold leading-tight tracking-tight text-[#0A1A2F] sm:text-[36px]"
          >
            Less follow-up for you. A simpler experience for your clients.
          </h2>
          <div className="mt-8 grid gap-5 md:grid-cols-2">
            <article className="rounded-xl border border-slate-200 p-6">
              <h3 className="text-lg font-semibold text-[#0A1A2F]">
                Freelance web designers
              </h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Keep each client's website text, visual assets, and feedback
                together so you can spend more time building.
              </p>
            </article>
            <article className="rounded-xl border border-slate-200 p-6">
              <h3 className="text-lg font-semibold text-[#0A1A2F]">
                Web design agencies
              </h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Coordinate content across website projects and keep your team
                aligned on what's ready.
              </p>
            </article>
          </div>
          <div className="mt-10 flex flex-col items-start justify-between gap-5 rounded-2xl border border-blue-100 bg-blue-50/70 p-6 sm:p-8 md:flex-row md:items-center">
            <div>
              <h3 className="text-xl font-bold text-[#0A1A2F]">
                Ready to stop chasing website content?
              </h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Start with a free workspace and create your first content
                request.
              </p>
            </div>
            <Link
              to="/sign-up"
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              Get started free
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
