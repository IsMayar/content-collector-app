import { useData } from '@/services/api/resourceApi'
import { QueryState } from '@/shared/components/ProductUI'

interface Deletion {
  state: 'QUEUED' | 'CLEANING' | 'PURGING' | 'SUCCEEDED'
  purgeAfter: string
  failureCode: string | null
}
export function ProjectDeletionNotice({
  workspace,
  project,
}: {
  workspace: string
  project: string
}) {
  const query = useData<Deletion>(
    `workspaces/${workspace}/project-deletions/${project}`,
    { pollingInterval: 15000 },
  )
  return (
    <section className="panel" aria-label="Project deletion status">
      <h2>Project deletion</h2>
      <QueryState query={query}>
        {query.data && (
          <p role="status">
            {query.data.state === 'SUCCEEDED'
              ? 'Permanent deletion completed.'
              : query.data.failureCode
                ? 'Private cleanup could not finish. Access remains revoked. The worker will retry; contact support if this persists.'
                : query.data.state === 'QUEUED'
                  ? `Client access is revoked. Permanent cleanup is scheduled after ${new Date(query.data.purgeAfter).toLocaleDateString()}.`
                  : 'Permanent cleanup is in progress. Client access remains revoked.'}
          </p>
        )}
      </QueryState>
    </section>
  )
}
