import { ProjectFileLibrary } from '@/features/projects/components/ProjectFileLibrary'
import type { Project } from '@/features/projects/types/project.types'
import { ConfirmDialog } from '@/shared/components/Feedback'
import {
  Badge,
  ErrorNotice,
  Heading,
  Panel,
} from '@/shared/components/ProductUI'
import { useCommand } from '@/shared/hooks/useCommand'
import { Archive, CheckCircle2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

export function FilesPanel({
  root,
  project,
}: {
  root: string
  project: Project
}) {
  return <ProjectFileLibrary root={root} project={project} />
}

export function CompletionPanel({
  root,
  project,
}: {
  root: string
  project: Project
}) {
  const command = useCommand(),
    [action, setAction] = useState('')
  const ready =
    project.progress.requiredTotal > 0 &&
    project.progress.approvedRequired === project.progress.requiredTotal
  return (
    <>
      <Heading
        title="Project completion"
        description="Review your progress, download approved content and archive when you’re finished."
      >
        <Badge>{project.state}</Badge>
      </Heading>
      <Panel
        title={
          ready
            ? 'All required content approved'
            : 'Content collection in progress'
        }
      >
        <div className="completion-callout">
          <CheckCircle2 size={36} />
          <div className="grow">
            <h3>
              {ready
                ? 'Ready for your final handoff'
                : 'Keep your project moving'}
            </h3>
            <p>
              {ready
                ? 'Create a final approved package before archiving.'
                : `${project.progress.clientActionRequired} required items still need client action.`}
            </p>
          </div>
          {project.permissions.canExport &&
            project.progress.approvedRequired +
              project.progress.optionalApproved >
              0 && (
              <Link className="primary-button" to="?tab=exports">
                Download approved package
              </Link>
            )}
        </div>
      </Panel>
      <Panel title="Need to make a change?">
        <p>
          You can reopen an approved item to request updates. Previous approvals
          remain in history.
        </p>
        <Link className="secondary-button" to="?tab=checklist">
          Reopen an item
        </Link>
      </Panel>
      {project.permissions.canManageAccess &&
        ['ACTIVE', 'PAUSED'].includes(project.state) && (
          <Panel title="Mark project complete">
            <p>Complete the project once all required content is approved.</p>
            <button
              className="primary-button"
              disabled={!ready}
              onClick={() => setAction('complete')}
            >
              Complete project
            </button>
          </Panel>
        )}
      <Panel
        title={
          project.state === 'ARCHIVED' ? 'Restore project' : 'Archive project'
        }
      >
        <div className="completion-callout">
          <Archive />
          <p className="grow">
            Archiving hides the project from active projects. You can restore it
            later.
          </p>
          <button
            className="danger-button"
            onClick={() =>
              setAction(project.state === 'ARCHIVED' ? 'restore' : 'archive')
            }
          >
            {project.state === 'ARCHIVED'
              ? 'Restore project'
              : 'Archive project'}
          </button>
        </div>
      </Panel>
      <ErrorNotice error={command.error} />
      <ConfirmDialog
        open={!!action}
        title={`${action === 'archive' ? 'Archive' : action === 'restore' ? 'Restore' : 'Complete'} this project?`}
        description={
          <>
            <p>Your content and submission history will be retained.</p>
            <ErrorNotice error={command.error} />
          </>
        }
        confirmLabel="Confirm"
        pending={command.pending}
        onCancel={() => setAction('')}
        onConfirm={() =>
          void (async () => {
            if (
              await command.run(`${root}/${action}`, {
                expectedVersion: project.version,
                reason: 'Project handoff',
              })
            )
              setAction('')
          })()
        }
      />
    </>
  )
}
