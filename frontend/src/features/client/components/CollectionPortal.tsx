import { Bell, FileText, LogOut, CheckCircle2 } from 'lucide-react'
import { Modal } from '@/shared/components/Modal'
import './ClientPortal.css'
import { ClientPreferences } from './ClientPreferences'
import { UnsavedDraftRecovery } from './UnsavedDraftRecovery'
import { useCallback, useEffect, useRef, useState } from 'react'
import { hasPendingClientUploads } from '../hooks/pendingClientUploads'
import { useLazyReadDraftQuery } from '../api/clientAnswersApi'
import { SubmittedAnswer } from '@/shared/components/SubmittedAnswer'
import {
  hasSectionContent,
  isDelivered,
  verifiedSubmission,
} from './sectionSubmission'
import { useInteraction } from '../hooks/useInteraction'
import { useNavigate } from 'react-router'
import type { CollectionData } from '../schemas/collectionSchema'
import { ClientDraftField } from './ClientDraftField'
import { pendingDrafts, clearPendingDrafts } from '../hooks/draftAutosave'
import { useCommand } from '@/shared/hooks/useCommand'
import { Heading, ErrorNotice } from '@/shared/components/ProductUI'
export function CollectionPortal({
  data,
  onRefresh,
}: {
  data: CollectionData
  onRefresh: () => void
}) {
  const interaction = useInteraction(data.project.id)
  useEffect(() => {
    interaction()
  }, [interaction])
  const [selected, setSelected] = useState(
    () =>
      data.sections.find((s) =>
        s.items.some((i) => i.state === 'CHANGES_REQUESTED'),
      )?.id ||
      data.sections.find((s) =>
        s.items.some((i) => i.required && !isDelivered(i.state)),
      )?.id ||
      data.sections[0]?.id ||
      '',
  )
  const [busy, setBusy] = useState(false)
  const [individualBusy, setIndividualBusy] = useState(false)
  const [reviewStructure, setReviewStructure] = useState(0)
  const [notice, setNotice] = useState('')
  const [saveStates, setSaveStates] = useState<Record<string, string>>({})
  const reportSaveState = useCallback((id: string, state: string) => {
    setSaveStates((old) => (old[id] === state ? old : { ...old, [id]: state }))
  }, [])
  const [review, setReview] = useState<
    | {
        id: string
        label: string
        item: CollectionData['sections'][number]['items'][number]
        value: unknown
        version: number
      }[]
    | null
  >(null)
  const locked = useRef(false)
  const attempts = useRef(
    new Map<string, { version: number; structure: number; key: string }>(),
  )
  const [read] = useLazyReadDraftQuery()
  const [preferences, setPreferences] = useState(
    () =>
      new URLSearchParams(window.location.search).get('preferences') === '1',
  )
  const command = useCommand(true)
  const navigate = useNavigate()
  const current =
    data.sections.find((s) => s.id === selected) ||
    data.sections.find((s) =>
      s.items.some((i) => i.state === 'CHANGES_REQUESTED'),
    ) ||
    data.sections.find((s) =>
      s.items.some((i) => i.required && !isDelivered(i.state)),
    ) ||
    data.sections[0]
  const sectionIndex = data.sections.findIndex((s) => s.id === current?.id)
  const currentSaveStates = current?.items.map((i) => saveStates[i.id]) || []
  const saveSummary = currentSaveStates.includes('error')
    ? 'Some answers need attention'
    : currentSaveStates.includes('saving')
      ? 'Saving answers…'
      : currentSaveStates.includes('saved')
        ? 'All changes saved'
        : 'Answers save automatically'
  const approved = data.sections
    .flatMap((s) => s.items)
    .filter((i) => i.required && i.state === 'APPROVED').length
  const changes = data.sections
    .flatMap((s) => s.items)
    .filter((i) => i.state === 'CHANGES_REQUESTED').length
  const required = data.sections
    .flatMap((s) => s.items)
    .filter((i) => i.required)
  const submitted = required.filter((i) =>
    ['SUBMITTED', 'APPROVED'].includes(i.state),
  ).length
  async function flush() {
    const visibleIds = new Set(
      data.sections.flatMap((s) =>
        s.items.map((i) => data.project.id + '/' + i.id),
      ),
    )
    const drafts = [...pendingDrafts.entries()]
      .filter(([key]) => visibleIds.has(key))
      .map(([, d]) => d)
    const results = await Promise.all(drafts.map((d) => d.flush()))
    return results.every(Boolean)
  }
  async function selectSection(id: string) {
    if (locked.current || individualBusy) return
    if (hasPendingClientUploads('client/projects/' + data.project.id)) {
      setNotice(
        'Your files are uploading. Wait until they are ready before changing sections.',
      )
      return
    }
    locked.current = true
    setBusy(true)
    setNotice('')
    try {
      if (!(await flush())) {
        setNotice(
          'Some drafts could not be saved. Resolve the highlighted errors before continuing.',
        )
        return
      }
      setSelected(id)
      setReview(null)
      requestAnimationFrame(() =>
        document.getElementById('section-' + id)?.focus(),
      )
    } finally {
      locked.current = false
      setBusy(false)
    }
  }

  async function reviewSection() {
    if (
      !current ||
      locked.current ||
      individualBusy ||
      !data.capabilities.canSubmit
    )
      return
    if (hasPendingClientUploads('client/projects/' + data.project.id)) {
      setNotice(
        'Wait until your files finish uploading and verification before submitting.',
      )
      return
    }
    locked.current = true
    setBusy(true)
    setNotice('')
    try {
      if (!navigator.onLine || !(await flush())) {
        setNotice(
          'Save your answers and reconnect before reviewing this section.',
        )
        return
      }
      const entries = []
      const missing = []
      for (const item of current.items) {
        if (isDelivered(item.state)) continue
        if (!item.canEdit) {
          if (item.required) missing.push(item.label + ' (not editable)')
          continue
        }
        const draft = pendingDrafts.get(data.project.id + '/' + item.id)
        const value = draft?.state.value ?? item.answer?.value
        if (
          item.assets.some((asset) =>
            ['RESERVED', 'UPLOADED', 'PROCESSING'].includes(asset.state),
          )
        ) {
          missing.push(item.label + ' (files still processing)')
          continue
        }
        if (!hasSectionContent(value)) {
          if (item.required) missing.push(item.label)
          continue
        }
        const latest = await read(
          { projectId: data.project.id, itemId: item.id },
          false,
        ).unwrap()
        if (
          latest.answer.version !==
          (draft?.state.version ?? item.answer?.version)
        ) {
          setNotice(
            'A saved answer changed. Reload or resolve the draft conflict before submitting: ' +
              item.label,
          )
          return
        }
        entries.push({
          id: item.id,
          label: item.label,
          item,
          value: latest.answer.value,
          version: latest.answer.version,
        })
      }
      if (missing.length) {
        setNotice(
          'Complete these questions before submitting: ' + missing.join(', '),
        )
        return
      }
      if (!entries.length) {
        setNotice('There are no new answers to submit in this section.')
        return
      }
      setReviewStructure(data.project.structureVersion)
      setReview(entries)
    } catch {
      setNotice(
        'Could not verify saved answers. Try reviewing the section again.',
      )
    } finally {
      locked.current = false
      setBusy(false)
    }
  }

  async function submitSection() {
    if (
      !review ||
      locked.current ||
      individualBusy ||
      !data.capabilities.canSubmit
    )
      return
    if (hasPendingClientUploads('client/projects/' + data.project.id)) {
      setNotice('Wait until your files finish uploading before submitting.')
      return
    }
    if (reviewStructure !== data.project.structureVersion) {
      setReview(null)
      setNotice(
        'The collection request changed. Review your answers again before submitting.',
      )
      return
    }
    locked.current = true
    setBusy(true)
    setNotice('')
    let submittedCount = 0
    const failures: string[] = []
    try {
      if (!navigator.onLine) {
        setNotice('Reconnect before submitting.')
        return
      }
      for (const entry of review) {
        const draft = pendingDrafts.get(data.project.id + '/' + entry.id)
        if (
          draft?.state.dirty ||
          draft?.state.conflict ||
          (draft && draft.state.version !== entry.version)
        ) {
          failures.push(entry.label + ' (draft changed)')
          continue
        }
        const old = attempts.current.get(entry.id)
        const structure = reviewStructure
        const attempt =
          old?.version === entry.version && old.structure === structure
            ? old
            : { version: entry.version, structure, key: crypto.randomUUID() }
        attempts.current.set(entry.id, attempt)
        const result = await command.run(
          `client/projects/${data.project.id}/items/${entry.id}/submit`,
          {
            expectedAnswerVersion: entry.version,
            expectedStructureVersion: structure,
          },
          'POST',
          { 'Idempotency-Key': attempt.key },
        )
        if (!verifiedSubmission(result)) {
          failures.push(entry.label)
          continue
        }
        draft?.pause()
        pendingDrafts.delete(data.project.id + '/' + entry.id)
        submittedCount++
      }
      setReview(null)
      setNotice(
        failures.length
          ? `${submittedCount} answer(s) confirmed submitted. Not confirmed: ${failures.join(', ')}. Check their status and correct any validation errors before retrying.`
          : `${submittedCount} answer(s) submitted for review.`,
      )
      onRefresh()
    } catch {
      setReview(null)
      setNotice(
        `${submittedCount} answer(s) confirmed. Reload to check remaining submission statuses before retrying.`,
      )
      onRefresh()
    } finally {
      locked.current = false
      setBusy(false)
    }
  }

  return (
    <div className="collection-portal section-form-portal">
      <Heading
        title={data.project.title}
        description="Complete your sections at your own pace. Your answers are saved as you work."
      >
        <div className="client-project-actions">
          <button
            type="button"
            className="secondary-button"
            aria-expanded={preferences}
            disabled={command.pending || busy || individualBusy || !!review}
            onClick={() => setPreferences(true)}
          >
            <Bell size={16} aria-hidden="true" /> Reminder preferences
          </button>
          <button
            type="button"
            className="secondary-button"
            disabled={command.pending || busy || individualBusy || !!review}
            onClick={async () => {
              if (
                hasPendingClientUploads('client/projects/' + data.project.id)
              ) {
                setNotice(
                  'Wait until your files finish uploading before leaving.',
                )
                return
              }
              if (!(await flush())) {
                setNotice('Resolve unsaved answers before leaving.')
                return
              }
              const result = await command.run(
                'client-access/logout',
                {},
                'POST',
              )
              if (result) {
                clearPendingDrafts()
                navigate('/client/access', { replace: true })
              }
            }}
          >
            <LogOut size={16} aria-hidden="true" /> Leave project
          </button>
        </div>
      </Heading>
      {required.length > 0 && (
        <div className="client-project-progress" aria-label="Project progress">
          <span>
            {submitted} of {required.length} required questions submitted ·{' '}
            {approved} approved
          </span>
          <progress
            value={submitted}
            max={required.length}
            aria-label="Submitted or approved required questions"
          />
          <strong>{Math.round((submitted / required.length) * 100)}%</strong>
        </div>
      )}
      <ErrorNotice error={command.error} />
      {changes > 0 && (
        <p className="section-change-summary" role="status">
          {changes} answer(s) need changes. Look for highlighted questions and
          reviewer feedback.
        </p>
      )}
      {notice && (
        <p className="section-form-notice" role="status">
          {notice}
        </p>
      )}
      {preferences && (
        <Modal
          title="Reminder preferences"
          className="client-reminder-modal"
          onClose={() => setPreferences(false)}
        >
          <div className="client-preferences-dialog">
            <ClientPreferences root={`client/projects/${data.project.id}`} />
          </div>
        </Modal>
      )}
      <UnsavedDraftRecovery projectId={data.project.id} />
      {!data.capabilities.canRespond && (
        <p role="status">
          This project is read-only. Your saved drafts remain available.
        </p>
      )}

      <div className="client-workspace">
        <nav className="client-checklist" aria-label="Requested sections">
          <p className="client-sections-label">
            <FileText size={16} aria-hidden="true" /> Content sections
          </p>
          {data.sections.map((s) => (
            <button
              key={s.id}
              className={current?.id === s.id ? 'selected' : ''}
              aria-label={s.title}
              aria-describedby={`section-progress-${s.id}`}
              aria-current={current?.id === s.id ? 'page' : undefined}
              disabled={busy || individualBusy || !!review}
              onClick={() => void selectSection(s.id)}
            >
              <span>{s.title}</span>
              <small id={`section-progress-${s.id}`}>
                {
                  s.items.filter((i) =>
                    ['SUBMITTED', 'APPROVED'].includes(i.state),
                  ).length
                }{' '}
                / {s.items.length}
              </small>
            </button>
          ))}
        </nav>
        <div className="client-editor">
          {current && (
            <label className="section-mobile-selector">
              Section {sectionIndex + 1} of {data.sections.length}
              <select
                value={current.id}
                disabled={busy || individualBusy || !!review}
                onChange={(e) => void selectSection(e.target.value)}
              >
                {data.sections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          {data.sections.map((s) => (
            <section key={s.id} hidden={s.id !== current?.id}>
              <header className="client-section-heading">
                <h2 tabIndex={-1} id={'section-' + s.id}>
                  {s.title}
                </h2>
                <span>
                  <CheckCircle2 size={15} aria-hidden="true" />{' '}
                  {
                    s.items.filter((i) =>
                      ['SUBMITTED', 'APPROVED'].includes(i.state),
                    ).length
                  }{' '}
                  of {s.items.length} submitted
                </span>
              </header>
              {!s.items.length && (
                <p className="client-empty-section">
                  No questions in this section yet.
                </p>
              )}
              <fieldset
                className="section-form-fields"
                disabled={busy || individualBusy || !!review}
              >
                {s.items.map((item) => (
                  <ClientDraftField
                    key={
                      item.id +
                      ':' +
                      (item.state === 'SUBMITTED' ? 'submitted' : 'editable')
                    }
                    item={item}
                    expanded={s.id === current?.id}
                    sectionMode
                    onToggle={() => {}}
                    onBusyChange={setIndividualBusy}
                    sectionBusy={busy || !!review}
                    onSaveState={reportSaveState}
                    projectId={data.project.id}
                    structureVersion={data.project.structureVersion}
                    onSaved={onRefresh}
                    canUpload={data.capabilities.canUpload}
                    canRespond={data.capabilities.canSubmit}
                  />
                ))}
              </fieldset>
              {s.id === current?.id && (
                <p className="section-save-summary" role="status">
                  {saveSummary}
                </p>
              )}
              {s.id === current?.id && (
                <footer className="section-form-footer">
                  <button
                    type="button"
                    className="secondary-button"
                    disabled={
                      busy || individualBusy || !!review || sectionIndex <= 0
                    }
                    onClick={() =>
                      void selectSection(data.sections[sectionIndex - 1].id)
                    }
                  >
                    Previous section
                  </button>
                  <div>
                    {data.capabilities.canSubmit &&
                      s.items.some(
                        (i) => i.canEdit && !isDelivered(i.state),
                      ) && (
                        <button
                          type="button"
                          className="primary-button"
                          disabled={busy || individualBusy || !!review}
                          onClick={() => void reviewSection()}
                        >
                          {busy ? 'Working…' : 'Review section'}
                        </button>
                      )}
                    <button
                      type="button"
                      className="secondary-button"
                      disabled={
                        busy ||
                        individualBusy ||
                        !!review ||
                        sectionIndex >= data.sections.length - 1
                      }
                      onClick={() =>
                        void selectSection(data.sections[sectionIndex + 1].id)
                      }
                    >
                      Next section
                    </button>
                  </div>
                </footer>
              )}
            </section>
          ))}
        </div>
      </div>
      {review && (
        <Modal
          title="Review section"
          pending={busy}
          onClose={() => {
            if (!locked.current) setReview(null)
          }}
        >
          <p>
            Check the answers below before sending them for review. Previously
            submitted answers are unchanged.
          </p>
          <div className="section-review-list">
            {review.map((entry) => (
              <div key={entry.id}>
                <strong>{entry.label}</strong>
                <SubmittedAnswer schema={entry.item} value={entry.value} />
              </div>
            ))}
          </div>
          {notice && <p role="status">{notice}</p>}
          <div className="section-form-footer">
            <button
              type="button"
              className="secondary-button"
              disabled={busy}
              onClick={() => setReview(null)}
            >
              Edit answers
            </button>
            <button
              type="button"
              className="primary-button"
              disabled={busy}
              onClick={() => void submitSection()}
            >
              {busy ? 'Submitting…' : 'Submit section'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
