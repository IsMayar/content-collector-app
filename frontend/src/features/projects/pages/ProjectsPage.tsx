import { useProjects } from '@/features/projects/api/projectsApi'
import type { WorkspaceDetail } from '@/features/workspace/types/workspace.types'
import { useData } from '@/services/api/resourceApi'
import { ProjectTable } from '@/features/projects/components/ProjectTable'
import { ProjectDeletionNotice } from '@/features/projects/components/ProjectDeletionNotice'
import { projectTypes } from '@/features/projects/types/projectOptions'
import {
  Empty,
  Field,
  Heading,
  QueryState,
} from '@/shared/components/ProductUI'
import { useWorkspace } from '@/shared/hooks/useWorkspace'
import { Link, useSearchParams } from 'react-router'

export function ProjectsPage() {
  const { id, base, owner } = useWorkspace()
  const [search, setSearch] = useSearchParams()
  const query = useProjects(id, search)
  const results = query.currentData as typeof query.data
  const access = useData<WorkspaceDetail>(`workspaces/${id}`, { skip: !owner })
  const canCreate = access.data?.entitlements.canWrite === true
  const readOnly = access.data?.entitlements.canWrite === false
  function filter(key: string, value: string) {
    const next = new URLSearchParams(search)
    if (value) next.set(key, value)
    else next.delete(key)
    if (key !== 'page') next.delete('page')
    setSearch(next)
  }
  return (
    <>
      <Heading
        title="Projects"
        description="Live client projects: track content, deadlines, reviews and delivery."
      >
        {owner &&
          (canCreate ? (
            <Link className="primary-button" to={`${base}/projects/new`}>
              ＋ Create project
            </Link>
          ) : (
            <button
              type="button"
              className="primary-button"
              disabled
              title={
                readOnly
                  ? 'Project creation is paused while the workspace is read-only.'
                  : 'Workspace editing permissions are being checked.'
              }
            >
              ＋ Create project
            </button>
          ))}
      </Heading>
      {owner && search.get('deletion') && (
        <ProjectDeletionNotice
          workspace={id}
          project={search.get('deletion')!}
        />
      )}
      {owner && !canCreate && !readOnly && (
        <p role="status" className="mb-4 text-sm text-slate-600">
          {access.isError
            ? 'Project creation is unavailable because workspace editing permissions could not be verified. Refresh the page to try again.'
            : 'Checking workspace editing permissions before enabling project creation…'}
        </p>
      )}
      <div className="filter-bar">
        <Field label="Search projects">
          <input
            type="search"
            value={search.get('search') || ''}
            placeholder="Search by project or customer"
            onChange={(e) => filter('search', e.target.value)}
          />
        </Field>
        <Field label="Status">
          <select
            value={search.get('state') || ''}
            onChange={(e) => filter('state', e.target.value)}
          >
            <option value="">All states</option>
            {['DRAFT', 'ACTIVE', 'PAUSED', 'COMPLETED', 'ARCHIVED'].map((s) => (
              <option key={s} value={s}>
                {s.charAt(0) + s.slice(1).toLowerCase()}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Sort by">
          <select
            value={search.get('sort') || 'updatedAt'}
            onChange={(e) => filter('sort', e.target.value)}
          >
            <option value="updatedAt">Recently updated</option>
            <option value="title">Project name</option>
            <option value="dueDate">Due date</option>
          </select>
        </Field>
      </div>
      <nav className="reference-tabs" aria-label="Project types">
        {[{ value: '', label: 'All projects' }, ...projectTypes].map((t) => (
          <button
            key={t.value}
            className={
              (search.get('projectType') || '') === t.value ? 'active' : ''
            }
            onClick={() => filter('projectType', t.value)}
            aria-pressed={(search.get('projectType') || '') === t.value}
          >
            {t.label}
          </button>
        ))}
      </nav>
      {['search', 'projectType', 'state', 'sort'].some((key) =>
        search.has(key),
      ) && (
        <button
          type="button"
          className="text-link mb-3"
          onClick={() => {
            const next = new URLSearchParams(search)
            for (const key of [
              'search',
              'projectType',
              'state',
              'sort',
              'page',
            ])
              next.delete(key)
            setSearch(next)
          }}
        >
          Clear filters
        </button>
      )}
      <QueryState
        query={{ ...query, isLoading: query.isFetching && !results }}
      >
        {results?.data.length ? (
          <>
            <ProjectTable projects={results.data} base={base} />
            <div className="pagination">
              <span>{results.page.totalElements} projects</span>
              <button
                className="secondary-button"
                disabled={!Number(search.get('page') || 0)}
                onClick={() =>
                  filter('page', String(Number(search.get('page')) - 1))
                }
              >
                Previous
              </button>
              <span>Page {Number(search.get('page') || 0) + 1}</span>
              <button
                className="secondary-button"
                disabled={
                  (Number(search.get('page') || 0) + 1) *
                    results.page.size >=
                  results.page.totalElements
                }
                onClick={() =>
                  filter('page', String(Number(search.get('page') || 0) + 1))
                }
              >
                Next
              </button>
            </div>
          </>
        ) : (
          <Empty
            title="No projects found"
            description={
              owner
                ? canCreate
                  ? 'Try another filter, or start a fresh collection.'
                  : 'There are no projects here yet. Project creation is paused until editing access is restored.'
                : 'Try another filter. If no projects are assigned to you yet, ask your workspace owner for access.'
            }
            to={owner ? `${base}/projects/new` : undefined}
            label="New project"
            disabledAction={owner && !canCreate}
          />
        )}
      </QueryState>
    </>
  )
}
