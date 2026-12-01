import { ProjectSymbol } from '@/features/projects/components/ProjectSymbol'
import { ProjectTable } from '@/features/projects/components/ProjectTable'
import { projectTypes } from '@/features/projects/types/projectOptions'
import { dashboardProjects, pendingRequired } from './dashboardProjects'
import { useData, workspaceApi } from '@/services/api/resourceApi'
import { Heading, Panel, QueryState } from '@/shared/components/ProductUI'
import { useWorkspace } from '@/shared/hooks/useWorkspace'
import {
  AlertTriangle,
  CalendarDays,
  Clock3,
  FolderKanban,
  Layers,
  Mail,
  Users,
} from 'lucide-react'
import { Link } from 'react-router'
import type { WorkspaceDetail } from '@/features/workspace/types/workspace.types'

export function DashboardPage() {
  const { id, base, owner, user } = useWorkspace()
  const query = workspaceApi.useAllProjectsQuery(id)
  const projects = query.currentData?.data || []
  const access = useData<WorkspaceDetail>(`workspaces/${id}`, { skip: !owner })
  const canCreate = owner && access.data?.entitlements.canWrite === true
  const { active, review, recent, clientAction, waiting } =
    dashboardProjects(projects)
  const today = new Date().toISOString().slice(0, 10)
  const nextWeek = new Date(Date.now() + 7 * 86400000)
    .toISOString()
    .slice(0, 10)
  const overdue = active.filter((p) => p.dueDate < today).length
  const due = active.filter(
    (p) => p.dueDate >= today && p.dueDate <= nextWeek,
  ).length
  return (
    <>
      <Heading
        title={`${owner ? 'Welcome back' : 'Good morning'}, ${user?.displayName.split(' ')[0] || 'there'}`}
        description={
          owner
            ? 'Manage client collections and see what needs attention.'
            : 'Track your assigned projects and submitted content.'
        }
      >
        {owner &&
          (canCreate ? (
            <Link className="primary-button" to={`${base}/projects/new`}>
              ＋ Create project
            </Link>
          ) : (
            <button
              className="primary-button"
              disabled
              type="button"
              title="Workspace editing access must be verified before creating projects."
            >
              ＋ Create project
            </button>
          ))}
      </Heading>
      <QueryState query={query}>
        {projects.length ? (
          <>
            <div className="metric-grid">
              {[
                {
                  Icon: FolderKanban,
                  value: active.length,
                  label: 'Active projects',
                  caption: 'Across all clients',
                },
                {
                  Icon: Users,
                  value: clientAction,
                  label: 'Client action',
                  caption: 'Waiting on client input',
                },
                {
                  Icon: Clock3,
                  value: waiting,
                  label: 'Awaiting review',
                  caption: 'Required answers pending',
                },
                {
                  Icon: CalendarDays,
                  value: due,
                  label: 'Due this week',
                  caption: 'Next 7 days',
                },
              ].map(({ Icon, value, label, caption }) => (
                <div className="metric-card" key={label}>
                  <Icon size={22} />
                  <div>
                    <span>{label}</span>
                    <strong>{value}</strong>
                    <small>{caption}</small>
                  </div>
                </div>
              ))}
            </div>
            <Panel
              title="Ready for review"
              action={<Link to={`${base}/projects`}>All projects</Link>}
            >
              {review.length ? (
                <div className="attention-list">
                  {review.slice(0, 5).map((project) => (
                    <Link
                      key={project.id}
                      to={`${base}/projects/${project.id}?tab=review`}
                    >
                      <span className="attention-icon">
                        <Clock3 size={20} aria-hidden="true" />
                      </span>
                      <span>
                        <strong>Review {project.title}</strong>
                        <small>
                          {pendingRequired(project)} required answers pending ·{' '}
                          {project.clientBusinessName}
                        </small>
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="subtle">
                  No required answers are waiting for review in active or paused
                  projects.
                </p>
              )}
            </Panel>
            <div className="dashboard-grid">
              <Panel
                title={owner ? 'Recent projects' : 'My assigned projects'}
                action={<Link to={`${base}/projects`}>View all projects</Link>}
              >
                <ProjectTable projects={recent.slice(0, 5)} base={base} />
              </Panel>
              <Panel title="Needs your attention">
                <div className="attention-list">
                  {[
                    {
                      Icon: Mail,
                      title: `${clientAction} projects need client input`,
                      caption: 'Outstanding client content',
                      path: 'projects?state=ACTIVE',
                    },
                    {
                      Icon: AlertTriangle,
                      title: `${overdue} projects overdue`,
                      caption: 'Past due date',
                      path: 'projects?state=ACTIVE&sort=dueDate',
                    },
                    ...(owner
                      ? [
                          {
                            Icon: Layers,
                            title: 'Start with a template',
                            caption: 'Save time on your next project',
                            path: 'templates',
                          },
                        ]
                      : []),
                  ].map(({ Icon, title, caption, path }) => (
                    <Link key={title} to={`${base}/${path}`}>
                      <span className="attention-icon">
                        <Icon size={20} />
                      </span>
                      <span>
                        <strong>{title}</strong>
                        <small>{caption}</small>
                      </span>
                    </Link>
                  ))}
                </div>
              </Panel>
            </div>
          </>
        ) : (
          <Panel>
            <div className="workspace-empty">
              <FolderKanban size={90} />
              <div>
                <h2>
                  {owner
                    ? 'Your workspace is ready. Create your first project'
                    : 'No assigned projects yet'}
                </h2>
                <p>
                  Collect client content, keep projects organised, and move
                  faster from content to launch.
                </p>
                {canCreate ? (
                  <Link className="primary-button" to={`${base}/projects/new`}>
                    ＋ Create project
                  </Link>
                ) : (
                  <p>
                    {owner
                      ? 'Project creation requires workspace editing access.'
                      : 'Your owner can assign projects to you.'}
                  </p>
                )}
              </div>
            </div>
            {canCreate && (
              <div className="empty-template-options">
                <h3>Start with a template</h3>
                <p>
                  Save time with a ready-to-use structure you can customise for
                  your client.
                </p>
                <div>
                  {projectTypes.map((t) => (
                    <Link
                      key={t.value}
                      to={`${base}/projects/new?type=${t.value}`}
                    >
                      <ProjectSymbol type={t.value} />
                      <span>
                        <strong>{t.label} template</strong>
                        <small>Choose your collection structure</small>
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </Panel>
        )}
      </QueryState>
    </>
  )
}
