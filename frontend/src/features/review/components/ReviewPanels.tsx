import { BrandAvatar } from '@/features/branding/BrandAvatar'
import type { SafeAuditEvent } from '@/features/review/types/review.types'
import { useData } from '@/services/api/resourceApi'
import { Activity } from 'lucide-react'
import { CardHeader } from '@/shared/components/AccessUI'
import { QueryState } from '@/shared/components/ProductUI'
import { useState } from 'react'

export function ActivityPanel({ root }: { root: string }) {
  const [page, setPage] = useState(0)
  const [search, setSearch] = useState('')
  const q = useData<{
    data: SafeAuditEvent[]
    page?: { page: number; size: number; totalElements: number }
  }>(`${root}/activity?page=${page}&size=20`)
  const events = (q.data?.data ?? []).filter((e) =>
    (e.action.replaceAll('_', ' ') + ' ' + e.actorDisplayName)
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  )
  return (
    <section className="project-view-card project-activity-card">
      <CardHeader
        icon={Activity}
        title="Project activity"
        subtitle="A record of project changes and submissions."
      />
      <div className="project-view-body">
        <input
          className="project-activity-search"
          type="search"
          aria-label="Search activity on this page"
          placeholder="Search activity…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <QueryState query={q}>
          {q.data?.data.length === 0 && (
            <p>
              No activity yet. Project changes and client submissions will
              appear here.
            </p>
          )}
          {q.data?.data.length && !events.length ? (
            <p className="subtle">No matching activity on this page.</p>
          ) : null}
          <ol className="project-activity-timeline">
            {events.map((e) => (
              <li key={e.id}>
                <BrandAvatar
                  name={e.actorDisplayName}
                  image={e.actorPhoto}
                  className="project-activity-avatar text-xs"
                />
                <div className="project-activity-event">
                  <strong>
                    {e.action
                      .toLowerCase()
                      .replaceAll('_', ' ')
                      .replace(/^./, (c) => c.toUpperCase())}
                  </strong>
                  <p>{e.actorDisplayName}</p>
                </div>
                <time dateTime={e.occurredAt}>
                  {new Date(e.occurredAt).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                  <span>
                    {new Date(e.occurredAt).toLocaleTimeString(undefined, {
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </span>
                </time>
              </li>
            ))}
          </ol>
          {q.data?.page && q.data.page.totalElements > 20 && (
            <nav aria-label="Activity pages" className="actions">
              <button
                className="secondary-button"
                disabled={page === 0 || q.isFetching}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </button>
              <span>Page {page + 1}</span>
              <button
                className="secondary-button"
                disabled={
                  (page + 1) * 20 >= q.data.page.totalElements || q.isFetching
                }
                onClick={() => setPage(page + 1)}
              >
                Next
              </button>
            </nav>
          )}
        </QueryState>
      </div>
    </section>
  )
}
export { ExportPanel } from '@/features/exports/components/ExportPanel'
