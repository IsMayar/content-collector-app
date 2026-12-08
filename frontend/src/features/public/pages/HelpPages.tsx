import { env } from '@/config/env'
import {
  CheckCircle,
  ChevronDown,
  FileText,
  FolderOpen,
  Image,
  LockKeyhole,
  Search,
  UserPlus,
} from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { PageHeading, publicWidth } from '../components/PublicSections'

const categories = [
  {
    Icon: UserPlus,
    title: 'Getting started',
    summary: 'Accounts and workspace setup',
  },
  {
    Icon: FolderOpen,
    title: 'Projects & templates',
    summary: 'Create and manage content requests',
  },
  {
    Icon: Image,
    title: 'Client portal',
    summary: 'Invitations, drafts and uploads',
  },
  {
    Icon: CheckCircle,
    title: 'Review & export',
    summary: 'Feedback, approvals and downloads',
  },
  {
    Icon: FileText,
    title: 'Billing & plans',
    summary: 'Plans, limits and payments',
  },
  {
    Icon: LockKeyhole,
    title: 'Account & security',
    summary: 'Passwords and access recovery',
  },
]

const topics = [
  {
    category: 'Getting started',
    title: 'How do I create a workspace?',
    body: 'Create an account, verify your email and follow the workspace setup steps.',
  },
  {
    category: 'Projects & templates',
    title: 'How do I create a project?',
    body: 'Open Projects and create a project. Choose a template or start from scratch, customize your questions and publish when ready.',
  },
  {
    category: 'Client portal',
    title: 'How do I invite a client?',
    body: 'Publish your project, then open Access. Add a contact and send a private invitation.',
  },
  {
    category: 'Client portal',
    title: 'How do I save a draft?',
    body: 'Enter your answers in the client checklist. A saved draft remains editable until you submit it for review.',
  },
  {
    category: 'Client portal',
    title: 'How do I upload photos and files?',
    body: 'Open the requested image or file question. Follow its size and type requirements and wait until files are ready before submitting.',
  },
  {
    category: 'Review & export',
    title: 'How do I review content?',
    body: 'Open Review in your project. Approve the submitted answer or request changes with feedback. Internal comments remain private to your team.',
  },
  {
    category: 'Review & export',
    title: 'How do I export content?',
    body: 'Use the project export controls to download approved content in an available format before the download link expires.',
  },
  {
    category: 'Billing & plans',
    title: 'How do I change my plan?',
    body: 'Workspace owners can open Billing from settings to review their plan and available changes.',
  },
  {
    category: 'Billing & plans',
    title: 'What if a payment or upgrade does not appear?',
    body: 'Check Billing for the current subscription and any pending change. Do not submit repeated payments while a confirmation is pending.',
  },
  {
    category: 'Client portal',
    title: 'What if an upload is not ready?',
    body: 'Wait for file processing to finish. If the file is rejected, check the supported format and size, then try a valid file. Contact the project owner if the issue persists.',
  },
  {
    category: 'Account & security',
    title: 'How do I recover access?',
    body: 'Workspace users can reset their password from Sign in. Clients with expired or revoked invitations can request a fresh link through their project access page, or contact the project owner.',
  },
]

export function HelpPage() {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const term = search.trim().toLowerCase()
  const filtered = topics.filter(
    (topic) =>
      (!category || topic.category === category) &&
      (topic.title + ' ' + topic.body + ' ' + topic.category)
        .toLowerCase()
        .includes(term),
  )

  return (
    <div className={publicWidth + ' py-12 sm:py-16'}>
      <PageHeading
        title="How can we help you?"
        description="Find answers and learn how to use Content Collector."
      />
      <label className="relative mx-auto mt-7 block max-w-2xl">
        <Search
          size={20}
          className="pointer-events-none absolute left-4 top-4 text-slate-500"
          aria-hidden="true"
        />
        <span className="sr-only">Search help topics</span>
        <input
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value)
            setCategory('')
          }}
          placeholder="Search help articles..."
          className="h-13 w-full rounded-xl border border-slate-300 bg-white pl-12 pr-4 text-base focus-visible:outline-2 focus-visible:outline-blue-600"
        />
      </label>
      <div
        className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        aria-label="Help categories"
      >
        {categories.map(({ Icon, title, summary }) => (
          <button
            type="button"
            key={title}
            aria-pressed={category === title}
            onClick={() => {
              setCategory(category === title ? '' : title)
              setSearch('')
            }}
            className={
              'flex min-h-24 items-center gap-4 rounded-xl border p-5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-blue-600 ' +
              (category === title
                ? 'border-blue-600 bg-blue-50'
                : 'border-slate-200 bg-white hover:bg-slate-50')
            }
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <Icon size={22} aria-hidden="true" />
            </span>
            <span>
              <strong className="block text-base">{title}</strong>
              <span className="mt-1 block text-sm text-slate-600">
                {summary}
              </span>
            </span>
          </button>
        ))}
      </div>
      <div className="mt-12 grid items-start gap-8 lg:grid-cols-[2fr_1fr]">
        <section aria-labelledby="help-results">
          <div className="flex items-center justify-between gap-3">
            <h2 id="help-results" className="text-2xl font-bold">
              {term ? 'Search results' : category || 'Popular questions'}
            </h2>
            {(term || category) && (
              <button
                type="button"
                className="text-sm font-semibold text-blue-700 underline"
                onClick={() => {
                  setSearch('')
                  setCategory('')
                }}
              >
                Clear
              </button>
            )}
          </div>
          <p role="status" className="mt-2 text-sm text-slate-600">
            {filtered.length} {filtered.length === 1 ? 'article' : 'articles'}
          </p>
          <div className="mt-4 divide-y divide-slate-200 rounded-xl border border-slate-200">
            {filtered.map(({ title, body }) => (
              <details key={title} className="group">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-blue-600 [&::-webkit-details-marker]:hidden">
                  {title}
                  <ChevronDown
                    size={18}
                    className="shrink-0 text-slate-500 group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <p className="px-4 pb-4 text-sm leading-6 text-slate-600">
                  {body}
                </p>
              </details>
            ))}
            {filtered.length === 0 && (
              <p className="p-5 text-sm text-slate-600">
                No articles found. Try a different search or choose a category.
              </p>
            )}
          </div>
        </section>
        <aside id="support" className="scroll-mt-24 rounded-xl bg-blue-50 p-6">
          <h2 className="text-xl font-bold">Still need help?</h2>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            For project questions, contact the person who invited you. For
            workspace access, try resetting your password.
          </p>
          <Link
            to="/forgot-password"
            className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-white px-4 text-sm font-semibold text-blue-700"
          >
            Reset password
          </Link>
          {env.supportEmail && (
            <a
              href={`mailto:${env.supportEmail}`}
              className="mt-4 block break-all text-sm font-semibold text-blue-700 underline"
            >
              Email customer support
            </a>
          )}
          <Link
            to="/pricing"
            className="mt-4 block text-sm font-semibold text-blue-700 underline"
          >
            View plans and billing information
          </Link>
        </aside>
      </div>
    </div>
  )
}

export function LegalPage({ terms = false }: { terms?: boolean }) {
  const title = terms ? 'Terms of Service' : 'Privacy Policy'
  const sections: ReadonlyArray<readonly [string, string]> = terms
    ? [
        [
          'Introduction',
          'This is a draft outline for Content Collector. Final terms require review and approval before launch.',
        ],
        [
          'Workspace access',
          'Agency accounts and project-scoped client access serve different roles. Workspace owners manage team assignments and client invitations.',
        ],
        [
          'Content and approvals',
          'Drafts remain separate from immutable submissions. Approval applies to a specific submitted revision.',
        ],
        [
          'Service availability',
          'This development preview is not a production service commitment. Subscription and provider integrations are subject to implementation and release verification.',
        ],
      ]
    : [
        [
          'Introduction',
          'This is a draft policy outline for Content Collector by AYAANTRIX. It must be reviewed and completed before launch.',
        ],
        [
          'Data collected',
          'The application handles account information, workspace membership, project content, uploaded files, submission history and operational delivery records.',
        ],
        [
          'Files and access',
          'Project files are intended to remain private. Access depends on current workspace, project and action permissions.',
        ],
        [
          'Retention',
          'Final retention periods, deletion procedures and legal obligations have not yet been approved for publication.',
        ],
        [
          'Your rights',
          'The final policy must identify the operator, applicable rights, request process and contact details before production launch.',
        ],
      ]

  return (
    <article className="mx-auto w-full max-w-4xl px-5 py-12 sm:px-8 sm:py-16">
      <nav aria-label="Breadcrumb" className="text-xs text-slate-500">
        <Link to="/" className="hover:text-blue-700 hover:underline">
          Home
        </Link>
        <span className="mx-2" aria-hidden="true">
          /
        </span>
        <span aria-current="page">{title}</span>
      </nav>
      <header className="mt-6 border-b border-slate-200 pb-7">
        <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
          Legal information
        </p>
        <h1 className="mt-2 text-[32px] font-bold tracking-tight text-[#0A1A2F] sm:text-[36px]">
          {title}
        </h1>
        <span className="mt-4 inline-flex rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900">
          Policy draft — not approved for publication
        </span>
        <p className="mt-4 text-[14px] leading-6 text-slate-600">
          This draft is provided for review. It is not an approved production
          policy.
        </p>
      </header>
      <div className="divide-y divide-slate-200">
        {sections.map(([heading, body], index) => (
          <section key={heading} id={`legal-${index}`} className="py-6">
            <h2 className="text-[17px] font-semibold text-slate-900">
              {index + 1}. {heading}
            </h2>
            <p className="mt-2 text-[14px] leading-7 text-slate-600">{body}</p>
          </section>
        ))}
      </div>
    </article>
  )
}
