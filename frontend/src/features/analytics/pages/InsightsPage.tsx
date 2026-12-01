import {
  ArrowRight,
  CheckCheck,
  ChevronDown,
  CircleCheck,
  Clock3,
  FolderKanban,
  ListChecks,
  Send,
  UsersRound,
} from 'lucide-react'
import type {
  Progress,
  ProjectSummary,
} from '@/features/projects/types/project.types'
import { workspaceApi } from '@/services/api/resourceApi'
import { Empty, Heading, QueryState } from '@/shared/components/ProductUI'
import { useWorkspace } from '@/shared/hooks/useWorkspace'
import type { Paged } from '@/shared/types/common.types'
import { useState } from 'react'
import { Link } from 'react-router'

const emptyProgress: Progress = {
  requiredTotal: 0,
  submittedRequired: 0,
  approvedRequired: 0,
  clientActionRequired: 0,
  optionalApproved: 0,
}

function ratio(part: number, total: number) {
  return total > 0
    ? Math.max(0, Math.min(100, Math.round((part / total) * 100)))
    : 0
}

function metricData(progress: Progress) {
  return [
    {
      label: 'Required items',
      value: progress.requiredTotal,
      Icon: ListChecks,
      iconClass: 'bg-slate-100 text-slate-700',
    },
    {
      label: 'Submitted answers',
      value: progress.submittedRequired,
      Icon: Send,
      iconClass: 'bg-sky-50 text-sky-700',
    },
    {
      label: 'Approved answers',
      value: progress.approvedRequired,
      Icon: CircleCheck,
      iconClass: 'bg-emerald-50 text-emerald-700',
    },
    {
      label: 'Waiting on client',
      value: progress.clientActionRequired,
      Icon: UsersRound,
      iconClass: 'bg-amber-50 text-amber-700',
    },
    {
      label: 'Agency review',
      value: Math.max(
        0,
        progress.submittedRequired - progress.approvedRequired,
      ),
      Icon: Clock3,
      iconClass: 'bg-violet-50 text-violet-700',
    },
  ]
}

type ProgressBreakdownProps = {
  progress: Progress
  ariaLabel: string
}

function ProgressBreakdown({ progress, ariaLabel }: ProgressBreakdownProps) {
  // Breakdown of required answers. Unsubmitted items are the remaining part.
  const required = progress.requiredTotal
  const approved = Math.min(required, Math.max(0, progress.approvedRequired))
  const awaitingReview = Math.min(
    Math.max(0, required - approved),
    Math.max(0, progress.submittedRequired - progress.approvedRequired),
  )
  const remaining = Math.max(0, required - approved - awaitingReview)

  const segments = [
    { label: 'Approved', value: approved, color: 'bg-emerald-500' },
    {
      label: 'Awaiting review',
      value: awaitingReview,
      color: 'bg-blue-500',
    },
    {
      label: 'Not submitted',
      value: remaining,
      color: 'bg-slate-200',
    },
  ]

  return (
    <div className="space-y-3">
      <div
        role="img"
        aria-label={`${ariaLabel}: ${approved} approved, ${awaitingReview} submitted awaiting review, ${remaining} remaining out of ${required} required items`}
        className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100"
      >
        {required > 0 &&
          segments.map((segment) => (
            <div
              key={segment.label}
              className={`${segment.color} transition-[width] duration-300`}
              style={{ width: `${(segment.value / required) * 100}%` }}
            />
          ))}
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600">
        {segments.map((segment) => (
          <span key={segment.label} className="inline-flex items-center gap-2">
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${segment.color}`}
            />
            {segment.label}{' '}
            <span className="font-semibold tabular-nums text-slate-900">
              {segment.value}
            </span>
          </span>
        ))}
      </div>
    </div>
  )
}

export function InsightsPage() {
  const { id, base, owner } = useWorkspace()
  const q = workspaceApi.useAllProjectsQuery(id)
  const loaded = q.currentData as Paged<ProjectSummary> | undefined
  const projects = loaded?.data || []
  const [project, setProject] = useState('')
  const selected = projects.find((entry) => entry.id === project) ?? projects[0]
  const truncated = (loaded?.page.totalElements ?? 0) > projects.length
  const scope = truncated
    ? 'Loaded projects'
    : owner
      ? 'Workspace overview'
      : 'Assigned projects overview'
  const totals = projects.reduce(
    (sum, { progress }) => ({
      requiredTotal: sum.requiredTotal + progress.requiredTotal,
      submittedRequired: sum.submittedRequired + progress.submittedRequired,
      approvedRequired: sum.approvedRequired + progress.approvedRequired,
      clientActionRequired:
        sum.clientActionRequired + progress.clientActionRequired,
      optionalApproved: sum.optionalApproved + progress.optionalApproved,
    }),
    { ...emptyProgress },
  )
  const activeCount = projects.filter((p) => p.state === 'ACTIVE').length
  const awaitingReviewCount = Math.max(
    0,
    totals.submittedRequired - totals.approvedRequired,
  )
  const approvalRate = ratio(totals.approvedRequired, totals.requiredTotal)
  const selectedApprovalRate = selected
    ? ratio(selected.progress.approvedRequired, selected.progress.requiredTotal)
    : 0

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-5 pb-8">
      <Heading
        title="Insights"
        description="See what is ready, what needs review, and where clients need to respond."
      />

      <QueryState query={{ ...q, isLoading: q.isFetching && !loaded }}>
        {projects.length ? (
          <div className="space-y-5">
            <section
              aria-labelledby="insights-overview-title"
              className="space-y-3"
            >
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2
                    id="insights-overview-title"
                    className="text-base font-semibold tracking-tight text-slate-900"
                  >
                    {scope}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Progress across {projects.length} accessible{' '}
                    {projects.length === 1 ? 'project' : 'projects'}
                  </p>
                </div>
                <Link
                  to={base + '/projects'}
                  className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-blue-700 no-underline hover:text-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                >
                  All projects
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>
              {truncated && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                  Showing {projects.length} of {loaded?.page.totalElements}{' '}
                  accessible projects. Totals reflect only loaded projects.
                </p>
              )}

              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <article className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-slate-600">
                      Required content approved
                    </p>
                    <span className="rounded-lg bg-blue-50 p-2 text-blue-600">
                      <CheckCheck size={18} aria-hidden="true" />
                    </span>
                  </div>
                  <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums text-slate-900">
                    {approvalRate}%
                  </p>
                  <p className="mt-1 text-xs leading-5 text-slate-500">
                    {totals.approvedRequired} of {totals.requiredTotal} required
                    answers
                  </p>
                  <div
                    className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100"
                    aria-hidden="true"
                  >
                    <div
                      className="h-full rounded-full bg-blue-600"
                      style={{ width: approvalRate + '%' }}
                    />
                  </div>
                </article>
                <article className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-slate-600">
                      Active projects
                    </p>
                    <span className="rounded-lg bg-slate-100 p-2 text-slate-600">
                      <FolderKanban size={18} aria-hidden="true" />
                    </span>
                  </div>
                  <p className="mt-3 text-3xl font-semibold tabular-nums text-slate-900">
                    {activeCount}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-slate-500">
                    Projects currently in progress
                  </p>
                </article>
                <article className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-slate-600">
                      Waiting on client
                    </p>
                    <span className="rounded-lg bg-amber-50 p-2 text-amber-700">
                      <UsersRound size={18} aria-hidden="true" />
                    </span>
                  </div>
                  <p className="mt-3 text-3xl font-semibold tabular-nums text-slate-900">
                    {totals.clientActionRequired}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-slate-500">
                    Items needing client action
                  </p>
                </article>
                <article className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-medium text-slate-600">
                      Awaiting review
                    </p>
                    <span className="rounded-lg bg-sky-50 p-2 text-sky-700">
                      <Clock3 size={18} aria-hidden="true" />
                    </span>
                  </div>
                  <p className="mt-3 text-3xl font-semibold tabular-nums text-slate-900">
                    {awaitingReviewCount}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-slate-500">
                    Submitted answers not yet approved
                  </p>
                </article>
              </div>
            </section>

            {/* Required-items breakdown. Uses no new API data. */}
            <section
              className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5"
              aria-labelledby="insights-content-title"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2
                    id="insights-content-title"
                    className="text-base font-semibold text-slate-900"
                  >
                    Content pipeline
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    A quick breakdown of required answers across your projects.
                  </p>
                </div>
                <span className="text-sm font-medium tabular-nums text-slate-700">
                  {totals.requiredTotal} required items
                </span>
              </div>
              <div className="mt-4">
                <ProgressBreakdown
                  progress={totals}
                  ariaLabel="Workspace content pipeline"
                />
              </div>
              <p className="mt-4 text-xs leading-5 text-slate-500">
                Only required answers are counted. Items needing client action
                may also be in the not-submitted group.
              </p>
            </section>

            {/* Project snapshot retains original manual selection and link. */}
            <section
              className="rounded-xl border border-slate-200 bg-white"
              aria-labelledby="insights-project-heading"
            >
              <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div>
                  <h2
                    id="insights-project-heading"
                    className="text-base font-semibold text-slate-900"
                  >
                    Project snapshot
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    A closer look at one project and its next steps.
                  </p>
                </div>
                <div className="relative w-full sm:w-72">
                  <label htmlFor="insights-project-select" className="sr-only">
                    Choose a project
                  </label>
                  <select
                    id="insights-project-select"
                    value={selected?.id || ''}
                    onChange={(e) => setProject(e.target.value)}
                    className="h-10 w-full appearance-none rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-10 text-sm font-medium text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-inset focus:ring-blue-500/20"
                  >
                    <option value="">Choose a project</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={17}
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500"
                    aria-hidden="true"
                  />
                </div>
              </div>
              {selected ? (
                <div className="space-y-4 px-4 py-4 sm:px-5">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                    <div className="min-w-0">
                      <h3 className="mt-1 break-words text-xl font-semibold tracking-tight text-slate-900">
                        {selected.title}
                      </h3>
                      <p className="mt-2 text-sm text-slate-500">
                        {selected.clientBusinessName} ·{' '}
                        {selected.progress.approvedRequired} of{' '}
                        {selected.progress.requiredTotal} required answers
                        approved
                      </p>
                    </div>
                    <div className="sm:text-right">
                      <p className="text-3xl font-semibold tabular-nums tracking-tight text-slate-900">
                        {selectedApprovalRate}%
                      </p>
                      <p className="text-xs text-slate-500">
                        Approval progress
                      </p>
                    </div>
                  </div>
                  <ProgressBreakdown
                    progress={selected.progress}
                    ariaLabel={`${selected.title} content pipeline`}
                  />
                  <dl
                    className="grid gap-3 sm:grid-cols-3"
                    aria-label={selected.title}
                  >
                    {metricData(selected.progress)
                      .filter(({ label }) =>
                        [
                          'Submitted answers',
                          'Waiting on client',
                          'Agency review',
                        ].includes(label),
                      )
                      .map(({ label, value, Icon, iconClass }) => (
                        <div
                          key={label}
                          className="rounded-lg border border-slate-200 bg-slate-50/60 p-3"
                        >
                          <span
                            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg ${iconClass}`}
                          >
                            <Icon size={17} aria-hidden="true" />
                          </span>
                          <dt className="mt-2 text-xs leading-5 text-slate-500">
                            {label}
                          </dt>
                          <dd className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">
                            {value}
                          </dd>
                        </div>
                      ))}
                  </dl>
                  <div className="flex justify-end border-t border-slate-100 pt-5">
                    <Link
                      to={`${base}/projects/${selected.id}?tab=checklist`}
                      className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white no-underline transition hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                    >
                      Open project content{' '}
                      <ArrowRight size={16} aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center px-5 py-7 text-center">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                    <FolderKanban size={18} aria-hidden="true" />
                  </div>
                  <h3 className="mt-2 text-sm font-semibold text-slate-900">
                    Choose a project to explore
                  </h3>
                  <p className="mt-1 max-w-sm text-sm leading-6 text-slate-500">
                    Select a project to see its progress and pending work.
                  </p>
                </div>
              )}
            </section>
          </div>
        ) : (
          loaded && (
            <Empty
              title="Your insights start with a project"
              description="Collect content to see progress here."
              to={`${base}/projects`}
              label="Open projects"
            />
          )
        )}
      </QueryState>
    </div>
  )
}
