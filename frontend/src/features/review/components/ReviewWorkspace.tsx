import { useState } from 'react'
import type { ProjectDetail } from '@/features/projects/types/project.types'
import type { Item } from '@/features/structure-editor/types/structure.types'
import { useProjectContacts } from '@/features/clients/api/clientsApi'
import { LiveRevisionReview } from './LiveReviewPanel'
import {
  filterReviewEntries,
  nextPending,
  reviewEntries,
  type ReviewFilter,
} from './reviewQueue'
import './ReviewWorkspace.css'

const filters: { id: ReviewFilter; label: string }[] = [
  { id: 'pending', label: 'Needs review' },
  { id: 'approved', label: 'Approved' },
  { id: 'changes', label: 'Changes requested' },
  { id: 'all', label: 'All submissions' },
]
const labels: Record<Item['state'], string> = {
  NOT_STARTED: 'To do',
  DRAFT: 'Draft',
  SUBMITTED: 'Needs review',
  CHANGES_REQUESTED: 'Changes requested',
  APPROVED: 'Approved',
}

export function ReviewWorkspace({
  data,
  root,
  initialItem = '',
  initialSection = '',
  initialRevision = '',
  onRefresh,
}: {
  data: ProjectDetail
  root: string
  initialItem?: string
  initialSection?: string
  initialRevision?: string
  onRefresh: () => void
}) {
  const [filter, setFilter] = useState<ReviewFilter>(
    initialItem ? 'all' : 'pending',
  )
  const [section, setSection] = useState(initialSection)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState(initialItem)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [commentDrafts] = useState(
    () => new Map<string, { CLIENT: string; INTERNAL: string }>(),
  )
  const [decisions, setDecisions] = useState<
    Record<string, { state: Item['state']; version: number }>
  >({})
  const { permissions, state } = data.project
  const canMutate = state === 'ACTIVE' || state === 'PAUSED'
  const contacts = useProjectContacts(permissions.canManageAccess ? root : '')
  const contactNames = new Map(
    permissions.canManageAccess && !contacts.isError
      ? contacts.data?.data.map((contact) => [contact.id, contact.name])
      : [],
  )
  const entries = reviewEntries(data.structure).map((entry) => {
    const local = decisions[entry.item.id]
    return local && local.version > entry.item.version
      ? { ...entry, item: { ...entry.item, ...local } }
      : entry
  })
  const submissions = entries.filter(
    ({ item }) =>
      !!item.currentRevisionId ||
      ['SUBMITTED', 'APPROVED', 'CHANGES_REQUESTED'].includes(item.state),
  )
  const queue = filterReviewEntries(submissions, filter, section, search)
  const active = queue.find(({ item }) => item.id === selected) || queue[0]
  const index = queue.findIndex(({ item }) => item.id === active?.item.id)

  function changeSelection(id: string) {
    if (busy) return
    setSelected(id)
    setNotice('')
  }

  return (
    <section className="review-workspace" aria-label="Content review workspace">
      <header className="review-workspace-heading">
        <div>
          <h2>Content review</h2>
          <p>Approve submitted answers or request changes.</p>
        </div>
        <button
          type="button"
          className="secondary-button"
          disabled={busy}
          onClick={onRefresh}
        >
          Refresh
        </button>
      </header>
      {!permissions.canReview && (
        <p className="review-workspace-notice">
          Read-only review access. You cannot approve or request changes.
        </p>
      )}
      {!canMutate && (
        <p className="review-workspace-notice">
          This project is not open for review decisions.
        </p>
      )}
      {notice && (
        <p role="status" className="review-workspace-notice">
          {notice}
        </p>
      )}
      <div
        className="review-workspace-filters"
        role="group"
        aria-label="Review status"
      >
        {filters.map((entry) => (
          <button
            type="button"
            key={entry.id}
            disabled={busy}
            aria-pressed={filter === entry.id}
            onClick={() => {
              setFilter(entry.id)
              setSelected('')
              setNotice('')
            }}
          >
            {entry.label}{' '}
            <span>
              {filterReviewEntries(submissions, entry.id, '', '').length}
            </span>
          </button>
        ))}
      </div>
      <div className="review-workspace-grid">
        <aside className="review-queue">
          <div className="review-queue-controls">
            <label>
              Search submissions
              <input
                type="search"
                value={search}
                disabled={busy}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setSelected('')
                }}
                placeholder="Search content…"
              />
            </label>
            <label>
              Section
              <select
                value={section}
                disabled={busy}
                onChange={(e) => {
                  setSection(e.target.value)
                  setSelected('')
                }}
              >
                <option value="">All sections</option>
                {data.structure
                  .filter((s) => s.enabled)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <nav aria-label="Review queue">
            {queue.map(({ item, sectionTitle }) => (
              <button
                type="button"
                key={item.id}
                disabled={busy}
                aria-current={active?.item.id === item.id ? 'true' : undefined}
                onClick={() => changeSelection(item.id)}
              >
                <span className="review-queue-section">{sectionTitle}</span>
                <strong>{item.label}</strong>
                <span
                  className={
                    'review-queue-state state-' + item.state.toLowerCase()
                  }
                >
                  {labels[item.state]}
                </span>
              </button>
            ))}
            {!queue.length && <p>No submissions match these filters.</p>}
          </nav>
        </aside>
        <div className="review-detail">
          {active ? (
            <>
              <header className="review-detail-header">
                <div>
                  <p>
                    {active.sectionTitle} · {index + 1} of {queue.length}
                  </p>
                  <h3>{active.item.label}</h3>
                  <span
                    className={
                      'review-queue-state state-' +
                      active.item.state.toLowerCase()
                    }
                  >
                    {labels[active.item.state]}
                  </span>
                </div>
                <div className="review-detail-navigation">
                  <button
                    type="button"
                    className="secondary-button"
                    disabled={busy || index <= 0}
                    onClick={() => changeSelection(queue[index - 1].item.id)}
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    className="secondary-button"
                    disabled={busy || index >= queue.length - 1}
                    onClick={() => changeSelection(queue[index + 1].item.id)}
                  >
                    Next
                  </button>
                </div>
              </header>
              {active.item.instructions && (
                <p className="review-question-instructions">
                  {active.item.instructions}
                </p>
              )}
              <LiveRevisionReview
                key={active.item.id + ':' + active.item.version}
                root={root}
                item={active.item}
                initialRevision={
                  active.item.id === initialItem ? initialRevision : ''
                }
                canReview={permissions.canReview}
                canMutate={canMutate}
                contacts={contactNames}
                workspace
                commentDrafts={commentDrafts}
                onBusyChange={setBusy}
                onDecision={(updated, advance) => {
                  setDecisions((old) => ({
                    ...old,
                    [updated.id]: {
                      state: updated.state,
                      version: updated.version,
                    },
                  }))
                  const next = advance
                    ? nextPending(queue, updated.id)
                    : updated.id
                  setNotice(
                    active.item.label +
                      (updated.state === 'APPROVED'
                        ? ' approved.'
                        : updated.state === 'CHANGES_REQUESTED'
                          ? ': feedback sent to client.'
                          : ' reopened.') +
                      (advance && !next
                        ? ' No more pending answers in this view.'
                        : ''),
                  )
                  if (advance) setSelected(next)
                  onRefresh()
                }}
              />
            </>
          ) : (
            <div className="review-workspace-empty">
              <h3>
                {filter === 'pending' && !search && !section
                  ? 'You’re caught up'
                  : 'No matching answers'}
              </h3>
              <p>
                Choose another filter or check back after the client submits
                content.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
