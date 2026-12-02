import {
  ArrowRight,
  CheckCheck,
  ChevronDown,
  Clock3,
  FolderKanban,
  Send,
  UsersRound,
} from 'lucide-react'
import type {
  Progress,
  ProjectSummary,
} from '@/features/projects/types/project.types'
import { workspaceApi } from '@/services/api/resourceApi'
import { Empty, QueryState } from '@/shared/components/ProductUI'
import { useWorkspace } from '@/shared/hooks/useWorkspace'
import type { Paged } from '@/shared/types/common.types'
import { useState } from 'react'
import { Link } from 'react-router'
import './InsightsPage.css'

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
      label: 'Submitted',
      value: progress.submittedRequired,
      Icon: Send,
      iconClass: 'bg-sky-50 text-sky-700',
    },
    {
      label: 'Waiting on client',
      value: progress.clientActionRequired,
      Icon: UsersRound,
      iconClass: 'bg-amber-50 text-amber-700',
    },
    {
      label: 'Awaiting review',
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
    <div className="insights-breakdown">
      <div
        role="img"
        aria-label={`${ariaLabel}: ${approved} approved, ${awaitingReview} submitted awaiting review, ${remaining} remaining out of ${required} required items`}
        className="insights-progress-track"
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
      <div className="insights-legend">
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
  const selected =
    projects.find((entry) => entry.id === project) ??
    projects.find(
      (entry) =>
        entry.state === 'ACTIVE' &&
        entry.progress.submittedRequired > entry.progress.approvedRequired,
    ) ??
    projects.find((entry) => entry.state === 'ACTIVE') ??
    projects[0]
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

  const metrics = [
    {
      label: 'Approval progress',
      value: approvalRate + '%',
      detail: `${totals.approvedRequired} of ${totals.requiredTotal} required answers`,
      Icon: CheckCheck,
      iconClass: 'bg-sky-50 text-sky-700',
    },
    {
      label: 'Active projects',
      value: activeCount,
      Icon: FolderKanban,
      iconClass: 'bg-slate-100 text-slate-700',
    },
    {
      label: 'Waiting on client',
      value: totals.clientActionRequired,
      Icon: UsersRound,
      iconClass: 'bg-amber-50 text-amber-700',
    },
    {
      label: 'Awaiting review',
      value: awaitingReviewCount,
      Icon: Clock3,
      iconClass: 'bg-blue-50 text-blue-700',
    },
  ]

  return (
    <div className="insights-dashboard">
      <header className="insights-header">
        <div>
          <h1>Insights</h1>
          <p>Track content progress and outstanding work.</p>
        </div>
        {loaded && (
          <div className="insights-header-actions">
            <span>
              {projects.length} {owner ? 'accessible' : 'assigned'}{' '}
              {projects.length === 1 ? 'project' : 'projects'}
            </span>
            <Link className="insights-link" to={base + '/projects'}>
              All projects <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
        )}
      </header>

      <QueryState query={{ ...q, isLoading: q.isFetching && !loaded }}>
        {projects.length ? (
          <div className="insights-content">
            {truncated && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                Showing {projects.length} of {loaded?.page.totalElements}{' '}
                accessible projects. Totals reflect only loaded projects.
              </p>
            )}
            <section aria-label={scope} className="insights-kpis">
              {metrics.map(({ label, value, detail, Icon, iconClass }) => (
                <article key={label} className="insights-kpi">
                  <span className={`insights-icon ${iconClass}`}>
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <div className="insights-kpi-copy">
                    <h2>{label}</h2>
                    <p className="insights-kpi-value">{value}</p>
                    {detail && <p className="insights-caption">{detail}</p>}
                  </div>
                </article>
              ))}
            </section>

            <section
              className="insights-panel insights-pipeline"
              aria-labelledby="insights-content-title"
            >
              <div className="insights-panel-heading">
                <div>
                  <h2 id="insights-content-title">Content pipeline</h2>
                  <p className="insights-caption">
                    Required answers across your projects.
                  </p>
                </div>
                <span className="insights-total">
                  {totals.requiredTotal} required items
                </span>
              </div>
              <ProgressBreakdown
                progress={totals}
                ariaLabel="Workspace content pipeline"
              />
              <p className="insights-caption">
                Required answers only, across all loaded project states.
                Client-action items may overlap with not submitted.
              </p>
            </section>

            <section
              className="insights-panel"
              aria-labelledby="insights-project-heading"
            >
              <div className="insights-panel-heading insights-project-header">
                <div>
                  <h2 id="insights-project-heading">Project snapshot</h2>
                  <p className="insights-caption">
                    Progress and next steps for one project.
                  </p>
                </div>
                <div className="insights-select">
                  <label htmlFor="insights-project-select" className="sr-only">
                    Choose a project
                  </label>
                  <select
                    id="insights-project-select"
                    value={selected?.id || ''}
                    onChange={(e) => setProject(e.target.value)}
                  >
                    <option value="">Choose a project</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={16}
                    className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500"
                    aria-hidden="true"
                  />
                </div>
              </div>
              {selected && (
                <div className="insights-project-body">
                  <div className="insights-project-summary">
                    <div className="min-w-0">
                      <h3>{selected.title}</h3>
                      <p className="insights-caption">
                        Client: {selected.clientBusinessName} ·{' '}
                        {selected.progress.requiredTotal} required answers
                      </p>
                    </div>
                    <div className="insights-project-rate">
                      <strong>{selectedApprovalRate}%</strong>
                      <p className="insights-caption">Approved</p>
                    </div>
                  </div>
                  <ProgressBreakdown
                    progress={selected.progress}
                    ariaLabel={`${selected.title} content pipeline`}
                  />
                  <div className="insights-project-footer">
                    <dl
                      className="insights-project-metrics"
                      aria-label={selected.title}
                    >
                      {metricData(selected.progress).map(
                        ({ label, value, Icon, iconClass }) => (
                          <div key={label} className="insights-project-metric">
                            <span className={`insights-icon ${iconClass}`}>
                              <Icon size={17} aria-hidden="true" />
                            </span>
                            <div className="min-w-0">
                              <dt>{label}</dt>
                              <dd>{value}</dd>
                            </div>
                          </div>
                        ),
                      )}
                    </dl>
                    <Link
                      to={`${base}/projects/${selected.id}?tab=checklist`}
                      className="insights-open"
                    >
                      Open project <ArrowRight size={16} aria-hidden="true" />
                    </Link>
                  </div>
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
