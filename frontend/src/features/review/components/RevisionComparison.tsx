import { useState } from 'react'
import { SubmittedAnswer } from '@/shared/components/SubmittedAnswer'
import { QueryState } from '@/shared/components/ProductUI'
import type {
  SubmissionRevision,
  SubmissionSummary,
} from '../types/review.types'
import { useSubmittedRevision } from './SubmittedRevisionValue'

export function RevisionComparison({
  root,
  itemId,
  revision,
  history,
}: {
  root: string
  itemId: string
  revision: SubmissionRevision
  history: SubmissionSummary[]
}) {
  const alternatives = history
    .filter(
      (entry) =>
        entry.itemId === itemId && entry.revisionId !== revision.revisionId,
    )
    .sort((a, b) => b.revisionNo - a.revisionNo)
  const [selected, setSelected] = useState('')
  const otherId =
    alternatives.find((entry) => entry.revisionId === selected)?.revisionId ||
    alternatives[0]?.revisionId ||
    ''
  const query = useSubmittedRevision(root, itemId, otherId)
  const other = query.data?.revision
  return (
    <section aria-label="Revision comparison" className="review-comparison">
      <label>
        Compare with{' '}
        <select value={otherId} onChange={(e) => setSelected(e.target.value)}>
          {alternatives.map((entry) => (
            <option key={entry.revisionId} value={entry.revisionId}>
              Revision {entry.revisionNo}
            </option>
          ))}
        </select>
      </label>
      <QueryState query={query}>
        {other && !query.isFetching && (
          <div className="review-comparison-grid">
            {[other, revision]
              .sort((a, b) => a.revisionNo - b.revisionNo)
              .map((entry) => (
                <article key={entry.revisionId}>
                  <h4>
                    Revision {entry.revisionNo}
                    {entry.revisionId === revision.revisionId
                      ? ' · selected'
                      : ''}
                  </h4>
                  <SubmittedAnswer
                    schema={entry.schemaSnapshot}
                    value={entry.valueSnapshot}
                  />
                  {entry.assets.length > 0 && (
                    <ul>
                      {entry.assets.map((asset) => (
                        <li key={asset.id}>{asset.originalName}</li>
                      ))}
                    </ul>
                  )}
                </article>
              ))}
          </div>
        )}
      </QueryState>
    </section>
  )
}
