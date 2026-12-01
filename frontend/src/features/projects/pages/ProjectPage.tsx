import { ArrowLeft, CalendarDays, Layers, MoreHorizontal } from 'lucide-react'
import { Modal } from '@/shared/components/Modal'
import { ProjectSymbol } from '@/features/projects/components/ProjectSymbol'
import './ProjectPage.css'
import './ProjectAccess.css'
import './ProjectViews.css'
import { ProjectContent } from '../components/ProjectContent'
import {
  ProjectOverview,
  projectPendingCount,
} from '../components/ProjectOverview'
import { ReviewWorkspace } from '@/features/review/components/ReviewWorkspace'
import { ProjectTeamAccess } from '../../workspace/components/ProjectTeamAccess'
import { useRef } from 'react'
import { LiveCompletionPanel } from '../components/LiveCompletionPanel'
import { env } from '@/config/env'
import { useProjectContacts } from '@/features/clients/api/clientsApi'
import { useProjectDetail } from '@/features/projects/api/projectsApi'
import { CustomerPanel } from '@/features/clients/components/CustomerPanel'
import { ContactsPanel } from '@/features/clients/components/ProjectContactsPanel'
import {
  CompletionPanel,
  FilesPanel,
} from '@/features/projects/components/FilesPanel'
import { RemindersPanel } from '@/features/reminders/components/RemindersPanel'
import {
  ActivityPanel,
  ExportPanel,
} from '@/features/review/components/ReviewPanels'
import type { TemplateDefinition } from '@/features/templates/types/template.types'
import { ConfirmDialog, useNotify } from '@/shared/components/Feedback'
import {
  Badge,
  Empty,
  ErrorNotice,
  Field,
  QueryState,
} from '@/shared/components/ProductUI'
import { Button } from '@/shared/components/AccessUI'
import { useCommand } from '@/shared/hooks/useCommand'
import { useWorkspace } from '@/shared/hooks/useWorkspace'
import { useState } from 'react'
import {
  Link,
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router'

const PROJECT_TYPE_LABEL: Record<string, string> = {
  WEBSITE: 'Website',
  WEB_APP: 'Web app',
  MOBILE_APP: 'Mobile app',
}

export function ProjectPage() {
  const { id, base, owner } = useWorkspace()
  const { projectId } = useParams()
  const navigate = useNavigate()
  const root = `workspaces/${id}/projects/${projectId}`
  const [search, setSearch] = useSearchParams()
  const tab = search.get('tab') || 'checklist'
  const query = useProjectDetail(
    id,
    projectId || '',
    ['overview', 'checklist', 'review'].includes(tab) ? 15000 : undefined,
  )
  const command = useCommand()
  const notify = useNotify()
  const [action, setAction] = useState('')
  const [moreOpen, setMoreOpen] = useState<boolean | null>(null)
  const [editDetails, setEditDetails] = useState(false)
  const [reason, setReason] = useState('')
  const operation = useRef<{
    signature: string
    key: string
    version: number
  } | null>(null)
  const lifecycleBusy = useRef(false)
  const [lifecycleError, setLifecycleError] = useState('')
  const [openContactForm, setOpenContactForm] = useState(false)
  const data = query.currentData as
    import('../types/project.types').ProjectDetail | undefined
  const p = data?.project
  const canEditRequest =
    !!p?.permissions.canEditStructure &&
    ['DRAFT', 'ACTIVE', 'PAUSED'].includes(p.state)
  const editingRequest = canEditRequest && search.get('edit') === 'request'
  const contacts = useProjectContacts(owner && tab === 'access' ? root : '')
  const publicationMissing = [
    !p?.dueDate && 'a due date',
    !data?.structure.some(
      (section) =>
        section.enabled !== false &&
        section.items.some((item) => item.enabled !== false),
    ) && 'an enabled question',
    !contacts.data?.data.some(
      (contact) =>
        contact.state === 'ACTIVE' &&
        Date.parse(contact.accessExpiresAt) > Date.now(),
    ) && 'an active client contact',
  ].filter(Boolean)
  const lifecycleActions =
    p?.state === 'ACTIVE'
      ? ['pause']
      : p?.state === 'PAUSED'
        ? ['resume']
        : p?.state === 'COMPLETED'
          ? ['reopen']
          : []
  const pendingReview = data ? projectPendingCount(data) : 0
  const projectTabs = [
    ['overview', 'Overview'],
    ['checklist', 'Content'],
    ['review', 'Review'],
    ['files', 'Files'],
    ...(owner ? [['access', 'Access']] : []),
  ]
  const moreTabs = [
    ...(owner ? [['reminders', 'Reminders']] : []),
    ['activity', 'Activity'],
    ...(p?.permissions.canExport ? [['exports', 'Exports']] : []),
    ...(owner ? [['completion', 'Completion']] : []),
  ]
  const moreActive = moreTabs.some(([key]) => key === tab)
  const showMore = moreOpen ?? moreActive

  async function saveTemplate() {
    if (!p || !data || !owner || command.pending) return
    const definition: TemplateDefinition = {
      schemaVersion: 1,
      key: `custom_${Date.now()}`,
      title: `${p.title} template`,
      projectType: p.projectType,
      industry: 'CUSTOM',
      sections: data.structure.map((section) => ({
        key: section.key,
        title: section.title,
        items: section.items.map((item) => ({
          key: item.key,
          label: item.label,
          type: item.type,
          instructions: item.instructions,
          example: item.example,
          required: item.required,
          validation: item.validation,
          visibleWhen: item.visibleWhen,
          enabled: item.enabled,
          ai: item.ai,
        })),
      })),
    }
    if (await command.run(`workspaces/${id}/templates`, { definition }))
      notify('Independent workspace template saved.')
  }

  const projectActions = p && owner && (
    <details
      className="project-actions-menu"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && event.currentTarget.open) {
          event.currentTarget.open = false
          event.currentTarget.querySelector('summary')?.focus()
        }
      }}
    >
      <summary aria-label="Project actions" title="Project actions">
        <MoreHorizontal size={20} aria-hidden="true" />
      </summary>
      <div
        className="project-actions-popover"
        onClick={(event) => {
          if ((event.target as HTMLElement).closest('button, a'))
            event.currentTarget.closest('details')?.removeAttribute('open')
        }}
      >
        <button
          type="button"
          disabled={command.pending || !p.permissions.canManageAccess}
          onClick={() => {
            command.clear()
            setEditDetails(true)
          }}
        >
          Edit project
        </button>
        <button
          type="button"
          disabled={command.pending || !p.permissions.canManageAccess}
          onClick={() => void saveTemplate()}
        >
          Save as template
        </button>
        <Link to="?tab=completion">Project completion</Link>
        <Link to={base + '/projects'}>All projects</Link>
        {p.permissions.canManageAccess &&
          lifecycleActions.map((a) => (
            <button
              key={a}
              type="button"
              disabled={command.pending}
              onClick={() => {
                operation.current = {
                  signature: a + ':' + reason.trim(),
                  key: crypto.randomUUID(),
                  version: p.version,
                }
                setLifecycleError('')
                setAction(a)
              }}
            >
              {a.charAt(0).toUpperCase() + a.slice(1).replaceAll('-', ' ')}{' '}
              project
            </button>
          ))}
        {p.permissions.canManageAccess && p.state !== 'DELETION_PENDING' && (
          <button
            type="button"
            className="project-delete-action"
            disabled={command.pending}
            onClick={() => {
              command.clear()
              operation.current = null
              setReason('')
              setLifecycleError('')
              setAction('delete-request')
            }}
          >
            Delete project
          </button>
        )}
      </div>
    </details>
  )

  async function lifecycle() {
    if (!p || lifecycleBusy.current) return
    if (action === 'reopen' && !reason.trim()) {
      setLifecycleError('Provide a reason for reopening this project.')
      return
    }
    const signature = action + ':' + reason.trim()
    if (operation.current?.signature !== signature)
      operation.current = {
        signature,
        key: crypto.randomUUID(),
        version: operation.current?.version ?? p.version,
      }
    lifecycleBusy.current = true
    setLifecycleError('')
    try {
      const result = await command.run<{ projectState: string }>(
        `${root}/${action}`,
        {
          expectedVersion: operation.current.version,
          reason: reason.trim() || undefined,
        },
        'POST',
        { 'Idempotency-Key': operation.current.key },
      )
      if (!result) return
      const expected: Record<string, string> = {
        publish: 'ACTIVE',
        pause: 'PAUSED',
        resume: 'ACTIVE',
        complete: 'COMPLETED',
        reopen: 'ACTIVE',
        archive: 'ARCHIVED',
        restore: 'PAUSED',
        'delete-request': 'DELETION_PENDING',
      }
      if (result.projectState !== expected[action]) {
        setLifecycleError(
          'The project state could not be verified. Refresh before continuing.',
        )
        return
      }
      if (action === 'delete-request') {
        notify(
          'Project removed. Access revoked; permanent cleanup is scheduled after 30 days.',
        )
        navigate(`${base}/projects?deletion=${p.id}`, { replace: true })
      } else notify(`Project ${action} completed.`)
      setAction('')
      setReason('')
      operation.current = null
    } finally {
      lifecycleBusy.current = false
    }
  }

  if (['responses', 'submissions', 'analytics', 'preview'].includes(tab)) {
    const target = new URLSearchParams({
      tab: ['responses', 'submissions'].includes(tab) ? 'review' : 'checklist',
    })
    for (const [key, alias] of [
      ['section', 'sectionId'],
      ['item', 'itemId'],
      ['revision', 'revisionId'],
    ]) {
      const value = search.get(key) || search.get(alias)
      if (value) target.set(key, value)
    }
    return <Navigate replace to={'?' + target.toString()} />
  }
  if (tab === 'details' && owner)
    return <Navigate replace to="?tab=checklist" />
  if (tab === 'assignments' && owner)
    return <Navigate replace to={'?tab=access#team-access'} />

  return (
    <QueryState query={{ ...query, isLoading: query.isFetching && !data }}>
      {p && data && (
        <>
          <Link className="project-back-link" to={base + '/projects'}>
            <ArrowLeft size={15} aria-hidden="true" /> All projects
          </Link>
          <div
            className={`au-page-head project-access-head project-unified-head${owner ? '' : ' team-project-head'}`}
          >
            <div className="au-summary">
              <ProjectSymbol
                type={p.projectType}
                industry={p.templateIndustry}
              />
              <div className="au-summary-main">
                <div className="au-summary-title-row">
                  <h1 className="au-summary-title">{p.title}</h1>
                  <Badge>{p.state}</Badge>
                </div>
                <div className="au-summary-meta">
                  <span className="au-meta-item">
                    <CalendarDays size={15} aria-hidden="true" />
                    {p.dueDate
                      ? 'Due ' +
                        new Date(p.dueDate + 'T12:00:00').toLocaleDateString(
                          undefined,
                          { month: 'short', day: 'numeric', year: 'numeric' },
                        )
                      : 'No due date'}
                  </span>
                  <span className="au-meta-item">
                    <Layers size={15} aria-hidden="true" />
                    {PROJECT_TYPE_LABEL[p.projectType]}
                  </span>
                  <span className="au-meta-item">{p.clientBusinessName}</span>
                </div>
              </div>
              <div className="au-summary-actions">
                {owner &&
                p.permissions.canManageAccess &&
                p.state === 'DRAFT' ? (
                  tab === 'access' &&
                  publicationMissing.includes('an active client contact') ? (
                    <Button
                      variant="primary"
                      onClick={() => setOpenContactForm(true)}
                    >
                      Add contact to publish
                    </Button>
                  ) : tab === 'access' ? (
                    <Button
                      variant="primary"
                      disabled={
                        command.pending ||
                        !contacts.data ||
                        publicationMissing.length > 0
                      }
                      title={
                        publicationMissing.length
                          ? `Before publishing, add ${publicationMissing.join(', ')}.`
                          : undefined
                      }
                      onClick={() => {
                        operation.current = null
                        setLifecycleError('')
                        setAction('publish')
                      }}
                    >
                      Publish project
                    </Button>
                  ) : (
                    <Link className="au-btn au-btn--primary" to="?tab=access">
                      Prepare to publish
                    </Link>
                  )
                ) : null}
                {projectActions}
              </div>
            </div>
          </div>
          <div
            className="project-progress-strip"
            aria-label="Project progress summary"
          >
            <span>
              <strong>
                {data.progress.submittedRequired}/{data.progress.requiredTotal}
              </strong>{' '}
              submitted
            </span>
            <span>
              <strong>
                {data.progress.approvedRequired}/{data.progress.requiredTotal}
              </strong>{' '}
              approved
            </span>
            <Link to="?tab=review">
              <strong>{pendingReview}</strong> awaiting review
            </Link>
          </div>
          <nav
            className="tabs project-refined-tabs"
            aria-label="Project sections"
          >
            {projectTabs.map(([key, label]) => (
              <Link
                key={key}
                to={'?tab=' + key}
                className={tab === key ? 'active' : ''}
                onClick={() => setMoreOpen(null)}
                aria-current={tab === key ? 'page' : undefined}
              >
                {label}
                {key === 'review' && pendingReview > 0 && (
                  <span aria-hidden="true" className="project-review-count">
                    {pendingReview}
                  </span>
                )}
              </Link>
            ))}
            <button
              type="button"
              className={
                moreActive
                  ? 'project-more-toggle active'
                  : 'project-more-toggle'
              }
              aria-expanded={showMore}
              aria-controls="project-more-views"
              onClick={() => setMoreOpen(!showMore)}
            >
              More
            </button>
          </nav>
          {showMore && (
            <nav
              id="project-more-views"
              aria-label="More project views"
              className="project-more-views"
            >
              {moreTabs.map(([key, label]) => (
                <Link
                  key={key}
                  to={'?tab=' + key}
                  className={tab === key ? 'active' : ''}
                  aria-current={tab === key ? 'page' : undefined}
                  onClick={() => setMoreOpen(null)}
                >
                  {label}
                </Link>
              ))}
            </nav>
          )}
          <ErrorNotice error={command.error} />
          {(![
            'overview',
            'checklist',
            'review',
            'activity',
            'files',
            'access',
            'assignments',
            'reminders',
            'completion',
            'details',
            'exports',
          ].includes(tab) ||
            ([
              'access',
              'assignments',
              'reminders',
              'completion',
              'details',
            ].includes(tab) &&
              !owner) ||
            (tab === 'exports' && !p.permissions.canExport)) && (
            <Empty
              title="This project view is unavailable"
              description="Choose Content or another permitted project view."
              to="?tab=checklist"
              label="Back to content"
            />
          )}
          {tab === 'overview' && <ProjectOverview data={data} owner={owner} />}
          {tab === 'checklist' && (
            <ProjectContent
              key={root}
              data={data}
              root={root}
              editing={editingRequest}
              reviewInWorkspace
              sectionId={search.get('section')}
              itemId={search.get('item')}
              revisionId={search.get('revision')}
              onSelectSection={(section) =>
                setSearch(
                  {
                    tab: 'checklist',
                    section,
                    ...(editingRequest ? { edit: 'request' } : {}),
                  },
                  { replace: true },
                )
              }
              onSelectItem={(item) => {
                const section = data.structure.find((s) =>
                  s.items.some((i) => i.id === (item || search.get('item'))),
                )
                setSearch(
                  {
                    tab: 'checklist',
                    ...(section ? { section: section.id } : {}),
                    ...(item ? { item } : {}),
                  },
                  { replace: true },
                )
              }}
              onEdit={
                canEditRequest
                  ? () => {
                      const next = new URLSearchParams(search)
                      if (editingRequest) next.delete('edit')
                      else next.set('edit', 'request')
                      setSearch(next, { replace: true })
                    }
                  : undefined
              }
            />
          )}
          {tab === 'review' && (
            <ReviewWorkspace
              key={
                root +
                ':' +
                (search.get('item') || search.get('itemId') || '') +
                ':' +
                (search.get('revision') || search.get('revisionId') || '')
              }
              data={data}
              root={root}
              initialItem={search.get('item') || search.get('itemId') || ''}
              initialSection={
                search.get('section') || search.get('sectionId') || ''
              }
              initialRevision={
                search.get('revision') || search.get('revisionId') || ''
              }
              onRefresh={() => void query.refetch()}
            />
          )}
          {tab === 'files' && <FilesPanel root={root} project={p} />}
          {tab === 'completion' &&
            owner &&
            (env.mocksEnabled ? (
              <CompletionPanel root={root} project={p} />
            ) : (
              <LiveCompletionPanel
                project={p}
                onAction={(a) => {
                  operation.current = null
                  setAction(a)
                }}
              />
            ))}
          {tab === 'access' && owner && (
            <section
              aria-label="Project access and permissions"
              className="au-stack project-access-layout"
            >
              <nav
                className="flex flex-wrap gap-2"
                aria-label="Access sections"
              >
                <a className="secondary-button" href="#client-access">
                  Client contacts
                </a>
                {p.permissions.canManageAccess && (
                  <a className="secondary-button" href="#team-access">
                    Team assignments
                  </a>
                )}
                <a className="secondary-button" href="#customer-details">
                  Customer details
                </a>
              </nav>
              <div id="client-access" className="scroll-mt-28">
                <ContactsPanel
                  key={root}
                  unpublished={p.state === 'DRAFT'}
                  publicationMissing={publicationMissing}
                  root={root}
                  clientId={p.clientId}
                  canManage={p.permissions.canManageAccess}
                  canInvite={['ACTIVE', 'PAUSED', 'COMPLETED'].includes(
                    p.state,
                  )}
                  onContactSaved={() => void contacts.refetch()}
                  openAddContact={openContactForm}
                  onAddContactOpened={() => setOpenContactForm(false)}
                />
              </div>
              {p.permissions.canManageAccess && (
                <ProjectTeamAccess root={root} />
              )}
              <div id="customer-details" className="scroll-mt-28">
                <CustomerPanel
                  key={p.clientId}
                  workspaceId={id}
                  clientId={p.clientId}
                  canManage={p.permissions.canManageAccess}
                />
              </div>
            </section>
          )}
          {tab === 'reminders' && owner && <RemindersPanel root={root} />}
          {tab === 'activity' && <ActivityPanel root={root} />}
          {tab === 'exports' && p.permissions.canExport && (
            <ExportPanel root={root} project={p} />
          )}
          {editDetails && owner && p.permissions.canManageAccess && (
            <Modal
              title="Edit project"
              onClose={() => setEditDetails(false)}
              pending={command.pending}
              className="project-edit-modal"
            >
              <form
                className="stack-form"
                onSubmit={async (e) => {
                  e.preventDefault()
                  if (command.pending) return
                  const values = Object.fromEntries(
                    new FormData(e.currentTarget),
                  )
                  if (
                    await command.run(
                      root,
                      { ...values, expectedVersion: p.version },
                      'PATCH',
                    )
                  ) {
                    notify('Project details saved.')
                    setEditDetails(false)
                  }
                }}
              >
                <Field label="Project name">
                  <input name="title" required defaultValue={p.title} />
                </Field>
                <Field label="Due date">
                  <input
                    name="dueDate"
                    type="date"
                    required
                    defaultValue={p.dueDate}
                  />
                </Field>
                <Field label="Timezone">
                  <input name="timezone" required defaultValue={p.timezone} />
                </Field>
                <ErrorNotice error={command.error} />
                <div className="project-edit-footer">
                  <button
                    type="button"
                    className="secondary-button"
                    disabled={command.pending}
                    onClick={() => setEditDetails(false)}
                  >
                    Cancel
                  </button>
                  <button className="primary-button" disabled={command.pending}>
                    {command.pending ? 'Saving…' : 'Save changes'}
                  </button>
                </div>
              </form>
            </Modal>
          )}
          <ConfirmDialog
            open={!!action}
            pending={command.pending}
            title={
              action === 'delete-request'
                ? 'Delete project?'
                : `${action.replaceAll('-', ' ')} project?`
            }
            description={
              <>
                {action === 'delete-request' ? (
                  <p>
                    Remove {p.title} from Projects and revoke client access?
                    This cannot be undone in the app. Content and files are
                    scheduled for permanent cleanup after the 30-day retention
                    period.
                  </p>
                ) : (
                  <p>
                    Changes affect client access and reminders. Existing
                    submissions and historical approvals are retained.
                  </p>
                )}
                {action === 'reopen' && (
                  <Field label="Reason">
                    <input
                      required
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                    />
                  </Field>
                )}
                <ErrorNotice error={lifecycleError || command.error} />
                {(lifecycleError || command.error) && (
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={async () => {
                      await query.refetch()
                      operation.current = null
                      setLifecycleError('')
                    }}
                  >
                    Refresh project state; keep reason
                  </button>
                )}
              </>
            }
            confirmLabel={
              action === 'delete-request'
                ? 'Delete project'
                : `Confirm ${action}`
            }
            onCancel={() => setAction('')}
            onConfirm={() => void lifecycle()}
          />
        </>
      )}
    </QueryState>
  )
}
