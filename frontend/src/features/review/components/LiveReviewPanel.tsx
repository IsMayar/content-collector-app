import { BrandAvatar } from '@/features/branding/BrandAvatar'
import {
  Check,
  Copy,
  MessageCircle,
  History,
  Lock,
  Clock,
  ChevronRight,
} from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useData } from '@/services/api/resourceApi'
import { useCommand } from '@/shared/hooks/useCommand'
import { ErrorNotice, Field, QueryState } from '@/shared/components/ProductUI'
import { ConfirmDialog } from '@/shared/components/Feedback'
import { SubmittedAnswer } from '@/shared/components/SubmittedAnswer'
import { downloadFile } from '@/shared/utils/download'
import type { Item } from '@/features/structure-editor/types/structure.types'
import type {
  SubmissionSummary,
  Comment,
  ReviewCommand,
} from '../types/review.types'
import { answerText, useSubmittedRevision } from './SubmittedRevisionValue'
import { decisionResultSchema } from '../schemas/reviewSchema'
export function LiveRevisionReview({
  root,
  item,
  canMutate = true,
  canReview = true,
  initialRevision = '',
  contacts,
}: {
  root: string
  item: Item
  canMutate?: boolean
  canReview?: boolean
  initialRevision?: string
  contacts?: ReadonlyMap<string, string>
}) {
  const history = useData<{ data: SubmissionSummary[] }>(
    `${root}/items/${item.id}/revisions`,
  )
  const [selected, setSelected] = useState(initialRevision)
  const revisionId = selected || item.currentRevisionId || ''
  const detail = useSubmittedRevision(root, item.id, revisionId)
  const revision = detail.data?.revision
  const copy = revision ? answerText(revision) : null
  const [copiedRevision, setCopiedRevision] = useState('')
  const [copyError, setCopyError] = useState(false)

  async function copySubmittedAnswer() {
    if (copy === null || !revision) return
    try {
      await navigator.clipboard.writeText(copy)
      setCopiedRevision(revision.revisionId)
      setCopyError(false)
    } catch {
      setCopyError(true)
    }
  }
  const command = useCommand()
  const [intent, setIntent] = useState<
    | (Omit<ReviewCommand, 'decision'> & {
        decision: ReviewCommand['decision'] | 'REOPEN'
      })
    | null
  >(null)
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const busy = useRef(false)
  const retry = useRef({ body: '', key: '' })
  const current =
    canReview &&
    canMutate &&
    !!revision &&
    item.state === 'SUBMITTED' &&
    revisionId === item.currentRevisionId &&
    !detail.isFetching
  async function confirm() {
    if (!intent || busy.current) return
    if (intent.decision !== 'APPROVE' && !reason.trim()) {
      setError('Explain the changes needed before sending feedback.')
      return
    }
    const body = {
      ...intent,
      reason: intent.decision !== 'APPROVE' ? reason.trim() : undefined,
    }
    const serialized = JSON.stringify(body)
    if (retry.current.body !== serialized)
      retry.current = { body: serialized, key: crypto.randomUUID() }
    busy.current = true
    setError('')
    setMessage('')
    try {
      const result = await command.run(
        `${root}/items/${item.id}/${intent.decision === 'REOPEN' ? 'reopen' : 'review-decisions'}`,
        body,
        'POST',
        { 'Idempotency-Key': retry.current.key },
      )
      if (!result) return
      if (intent.decision === 'REOPEN') {
        const reopened = result as {
          item?: { id?: string; state?: string; version?: number }
        }
        if (
          reopened.item?.id !== item.id ||
          reopened.item.state !== 'DRAFT' ||
          typeof reopened.item.version !== 'number'
        ) {
          setError(
            'The reopened state could not be verified. Refresh before continuing.',
          )
          return
        }
        setMessage('Item reopened. Historical approvals remain unchanged.')
        setIntent(null)
        setReason('')
        void detail.refetch()
        return
      }
      const parsed = decisionResultSchema.safeParse(result)
      if (
        !parsed.success ||
        parsed.data.decision.revisionId !== intent.revisionId ||
        parsed.data.item.id !== item.id ||
        parsed.data.decision.decision !== intent.decision ||
        parsed.data.item.state !==
          (intent.decision === 'APPROVE' ? 'APPROVED' : 'CHANGES_REQUESTED')
      ) {
        setError(
          'The response could not be verified. Reload the current review state before continuing.',
        )
        return
      }
      setMessage(
        parsed.data.item.state === 'APPROVED'
          ? 'Exact submitted revision approved.'
          : 'Changes requested. Your feedback is visible to the client.',
      )
      setIntent(null)
      setReason('')
      void detail.refetch()
    } finally {
      busy.current = false
    }
  }
  return (
    <div className="revision-layout compact-review">
      <div className="content-revision">
        {!revisionId && (
          <div className="review-empty">
            <Clock size={18} aria-hidden="true" />
            <span>Awaiting client submission</span>
          </div>
        )}
        {revisionId && (
          <QueryState query={detail}>
            {revision && !detail.isFetching && (
              <>
                <div className="review-answer-card">
                  <div className="review-answer-preview">
                    {copy !== null && (
                      <button
                        type="button"
                        onClick={() => void copySubmittedAnswer()}
                        aria-label="Copy submitted answer"
                        title="Copy submitted answer"
                        className="review-copy-button"
                      >
                        {copiedRevision === revision.revisionId ? (
                          <Check size={15} aria-hidden="true" />
                        ) : (
                          <Copy size={15} aria-hidden="true" />
                        )}
                        {copiedRevision === revision.revisionId
                          ? 'Copied'
                          : 'Copy'}
                      </button>
                    )}
                    <div className="review-answer-value">
                      <SubmittedAnswer
                        schema={revision.schemaSnapshot}
                        value={revision.valueSnapshot}
                      />
                    </div>
                    {copyError && (
                      <p role="status" className="text-xs text-red-600">
                        Unable to copy. Check clipboard permissions and try
                        again.
                      </p>
                    )}
                  </div>
                  {revision.assets.map((a) => (
                    <button
                      type="button"
                      className="text-link"
                      key={a.id}
                      onClick={async () => {
                        const variant = a.availableVariants.includes('ORIGINAL')
                          ? 'ORIGINAL'
                          : 'WORKING'
                        const result = await command.run<{ url: string }>(
                          `${root}/assets/${a.id}/download`,
                          { variant },
                        )
                        if (result)
                          try {
                            await downloadFile(
                              result.url,
                              variant === 'WORKING'
                                ? a.originalName.replace(/\.[^.]+$/, '') +
                                    '.png'
                                : a.originalName,
                            )
                          } catch {
                            setError('Download failed. Please try again.')
                          }
                      }}
                    >
                      Download {a.originalName}
                    </button>
                  ))}
                  <div className="revision-meta-actions">
                    <p className="subtle">
                      Submitted{' '}
                      <time dateTime={revision.submittedAt}>
                        {new Date(revision.submittedAt).toLocaleString()}
                      </time>{' '}
                      · Revision {revision.revisionNo}
                      {contacts?.get(revision.submittedByContactId) && (
                        <> · {contacts.get(revision.submittedByContactId)}</>
                      )}
                    </p>
                    {current && (
                      <div className="revision-actions">
                        <div className="actions">
                          <button
                            type="button"
                            className="secondary-button approve-revision-button"
                            disabled={!current || command.pending}
                            onClick={() => {
                              setError('')
                              setIntent({
                                revisionId,
                                expectedItemVersion: item.version,
                                decision: 'APPROVE',
                              })
                            }}
                          >
                            <Check size={18} aria-hidden="true" /> Approve
                          </button>
                          <button
                            type="button"
                            className="secondary-button"
                            disabled={!current || command.pending}
                            onClick={() => {
                              setError('')
                              setIntent({
                                revisionId,
                                expectedItemVersion: item.version,
                                decision: 'REQUEST_CHANGES',
                              })
                            }}
                          >
                            <MessageCircle size={18} aria-hidden="true" />{' '}
                            Request changes
                          </button>
                        </div>
                      </div>
                    )}
                    {!current && (
                      <div className="review-readonly-row">
                        <span>
                          <Lock size={14} aria-hidden="true" />
                          {item.state === 'APPROVED' &&
                          revisionId === item.currentRevisionId
                            ? 'Approved · read-only'
                            : revisionId !== item.currentRevisionId
                              ? 'Historical revision · read-only'
                              : 'Read-only submission'}
                        </span>
                        {canReview &&
                          canMutate &&
                          item.state === 'APPROVED' &&
                          revisionId === item.currentRevisionId && (
                            <button
                              type="button"
                              className="secondary-button"
                              disabled={command.pending}
                              onClick={() => {
                                setReason('')
                                setError('')
                                setIntent({
                                  revisionId,
                                  expectedItemVersion: item.version,
                                  decision: 'REOPEN',
                                })
                              }}
                            >
                              Reopen approved item
                            </button>
                          )}
                      </div>
                    )}
                  </div>
                  {detail.data?.decisions?.some(
                    (d) => d.decision === 'APPROVE',
                  ) && (
                    <ul
                      className="revision-decisions"
                      aria-label="Review decisions"
                    >
                      {detail.data.decisions
                        .filter((d) => d.decision === 'APPROVE')
                        .map((d) => (
                          <li key={d.id}>
                            <strong>Approved</strong> · {d.reviewerDisplayName}{' '}
                            ·{' '}
                            <time>
                              {new Date(d.reviewedAt).toLocaleString()}
                            </time>
                            {d.reason && (
                              <p className="preserve-text">{d.reason}</p>
                            )}
                          </li>
                        ))}
                    </ul>
                  )}
                </div>
              </>
            )}
          </QueryState>
        )}
        {((history.data?.data.length || 0) > 1 ||
          (!item.currentRevisionId && !!history.data?.data.length)) && (
          <details className="revision-history">
            <summary>
              <History size={15} aria-hidden="true" />
              <span>Version history ({history.data?.data.length || 0})</span>
              <ChevronRight
                size={15}
                className="review-disclosure-chevron"
                aria-hidden="true"
              />
            </summary>
            <QueryState query={history}>
              <ul aria-label="Submitted revisions">
                {history.data?.data.map((r) => (
                  <li key={r.revisionId}>
                    <button
                      type="button"
                      disabled={command.pending}
                      aria-pressed={revisionId === r.revisionId}
                      onClick={() => {
                        setSelected(r.revisionId)
                        setMessage('')
                      }}
                    >
                      <span>
                        Revision {r.revisionNo}
                        {r.revisionId === item.currentRevisionId && (
                          <span className="revision-current">Current</span>
                        )}
                      </span>
                      <time dateTime={r.submittedAt}>
                        {new Date(r.submittedAt).toLocaleString()}
                      </time>
                    </button>
                  </li>
                ))}
              </ul>
            </QueryState>
          </details>
        )}
        {history.isError && <QueryState query={history}>{null}</QueryState>}
        <ErrorNotice error={error || command.error} />
        {message && <p role="status">{message}</p>}
      </div>
      <ReviewComments root={root} itemId={item.id} canComment={canMutate} />
      <ConfirmDialog
        open={!!intent}
        pending={command.pending}
        title={
          intent?.decision === 'APPROVE'
            ? 'Approve this exact revision?'
            : intent?.decision === 'REOPEN'
              ? 'Reopen approved item?'
              : 'Request changes'
        }
        description={
          <>
            <p>
              {intent?.decision === 'REOPEN'
                ? 'The client can edit and resubmit this answer. Previous approvals and versions are retained.'
                : intent?.decision === 'APPROVE'
                  ? `Approve revision ${revision?.revisionNo}. Previous versions are retained.`
                  : 'Tell the client what to change before resubmitting.'}
            </p>
            {intent?.decision !== 'APPROVE' && (
              <Field label="Feedback shared with the client">
                <textarea
                  value={reason}
                  maxLength={5000}
                  rows={3}
                  placeholder="Explain what needs to change…"
                  required
                  disabled={command.pending}
                  onChange={(e) => setReason(e.target.value)}
                />
              </Field>
            )}
            <ErrorNotice error={error || command.error} />
          </>
        }
        confirmLabel={
          intent?.decision === 'APPROVE'
            ? 'Approve'
            : intent?.decision === 'REOPEN'
              ? 'Reopen item'
              : 'Send feedback'
        }
        onCancel={() => setIntent(null)}
        onConfirm={() => void confirm()}
      />
    </div>
  )
}
export function ReviewComments({
  root,
  itemId,
  canComment = true,
}: {
  root: string
  itemId: string
  canComment?: boolean
}) {
  const query = useData<{ data: Comment[] }>(`${root}/items/${itemId}/comments`)
  const command = useCommand()
  const [openChannel, setOpenChannel] = useState<'CLIENT' | 'INTERNAL' | null>(
    null,
  )
  const panelId = useId()
  const visibility = openChannel ?? 'CLIENT'
  const [drafts, setDrafts] = useState({ CLIENT: '', INTERNAL: '' })
  const body = drafts[visibility]
  return (
    <section className="content-conversation">
      <div
        className="review-discussion-toolbar"
        role="group"
        aria-label="Discussion"
      >
        {(['CLIENT', 'INTERNAL'] as const).map((channel) => {
          const count = query.data?.data.filter(
            (c) => c.visibility === channel,
          ).length
          const Icon = channel === 'INTERNAL' ? Lock : MessageCircle
          return (
            <button
              key={channel}
              type="button"
              aria-expanded={openChannel === channel}
              aria-controls={panelId}
              disabled={command.pending}
              onClick={() => {
                command.clear()
                setOpenChannel((previous) =>
                  previous === channel ? null : channel,
                )
              }}
            >
              <Icon size={15} aria-hidden="true" />
              {channel === 'CLIENT' ? 'Client comments' : 'Internal notes'}
              {count !== undefined && (
                <span className="review-discussion-count">{count}</span>
              )}
              <ChevronRight
                size={14}
                className="review-disclosure-chevron"
                aria-hidden="true"
              />
            </button>
          )
        })}
      </div>
      {query.isError && !openChannel && (
        <QueryState query={query}>{null}</QueryState>
      )}
      <div id={panelId} hidden={!openChannel}>
        {openChannel && (
          <div className="review-discussion-body">
            <p className="review-discussion-visibility">
              {visibility === 'CLIENT'
                ? 'Visible to the client'
                : 'Private · agency members only'}
            </p>
            <QueryState query={query}>
              {!canComment &&
                query.data &&
                !query.data.data.some((c) => c.visibility === visibility) && (
                  <p className="review-comment-empty">No messages yet.</p>
                )}
              <ul>
                {query.data?.data
                  .filter((c) => c.visibility === visibility)
                  .map((c) => (
                    <li key={c.id} className="conversation-message">
                      <BrandAvatar
                        name={c.authorDisplayName}
                        image={c.authorPhoto}
                        className="conversation-avatar"
                      />
                      <strong>
                        {c.authorDisplayName}
                        {c.visibility === 'INTERNAL' && (
                          <span className="comment-author-role">Agency</span>
                        )}
                      </strong>
                      <p className="preserve-text">{c.body}</p>
                      <time dateTime={c.createdAt}>
                        {new Date(c.createdAt).toLocaleString()}
                      </time>
                    </li>
                  ))}
              </ul>
            </QueryState>
            {canComment && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault()
                  if (!body.trim() || command.pending) return
                  if (
                    await command.run(`${root}/items/${itemId}/comments`, {
                      body: body.trim(),
                      visibility,
                    })
                  )
                    setDrafts((previous) => ({ ...previous, [visibility]: '' }))
                }}
              >
                <Field label="Comment">
                  <textarea
                    placeholder={
                      visibility === 'CLIENT'
                        ? 'Write a comment to the client…'
                        : 'Write a private note…'
                    }
                    rows={2}
                    required
                    maxLength={5000}
                    value={body}
                    disabled={command.pending}
                    onChange={(e) => {
                      const value = e.target.value
                      setDrafts((previous) => ({
                        ...previous,
                        [visibility]: value,
                      }))
                    }}
                  />
                </Field>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={command.pending || !body.trim()}
                >
                  {visibility === 'CLIENT' ? 'Add comment' : 'Add note'}
                </button>
              </form>
            )}
            <ErrorNotice error={command.error} />
          </div>
        )}
      </div>
    </section>
  )
}
