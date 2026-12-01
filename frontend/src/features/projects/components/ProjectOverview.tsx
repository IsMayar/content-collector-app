import type { ProjectDetail } from '../types/project.types'
import {
  reviewEntries,
  filterReviewEntries,
} from '@/features/review/components/reviewQueue'
import { Link } from 'react-router'
import { DualProgress, Panel } from '@/shared/components/ProductUI'

export function projectPendingCount(data: ProjectDetail) {
  return filterReviewEntries(reviewEntries(data.structure), 'pending', '', '')
    .length
}

export function ProjectOverview({
  data,
  owner,
}: {
  data: ProjectDetail
  owner: boolean
}) {
  const { project, progress } = data
  const pending = projectPendingCount(data)
  const active = ['ACTIVE', 'PAUSED'].includes(project.state)
  const complete =
    progress.requiredTotal > 0 &&
    progress.approvedRequired === progress.requiredTotal
  const next =
    project.state === 'DRAFT' && owner && project.permissions.canManageAccess
      ? {
          title: 'Prepare to publish',
          description:
            'Check your content request and client access before publishing.',
          tab: 'access',
        }
      : active && pending > 0 && project.permissions.canReview
        ? {
            title: 'Review submissions',
            description: pending + ' submitted answers are waiting for review.',
            tab: 'review',
          }
        : active && complete && owner && project.permissions.canManageAccess
          ? {
              title: 'Complete project',
              description:
                'All required answers are approved. Review completion options.',
              tab: 'completion',
            }
          : progress.clientActionRequired > 0 && active
            ? {
                title: 'View content request',
                description:
                  progress.clientActionRequired +
                  ' required answers need client action.',
                tab: 'checklist',
              }
            : {
                title: 'View content',
                description: 'See the latest content and submission progress.',
                tab: 'checklist',
              }
  return (
    <div className="project-overview-grid">
      <Panel title="Next action">
        <h3>{next.title}</h3>
        <p className="subtle">{next.description}</p>
        <Link className="primary-button" to={'?tab=' + next.tab}>
          {next.title}
        </Link>
      </Panel>
      <Panel title="Required content">
        <DualProgress progress={progress} />
        <p className="subtle">
          {pending} answers awaiting review, including optional answers.
        </p>
      </Panel>
      <Panel title="Project details">
        <dl className="summary-list">
          <div>
            <dt>Customer</dt>
            <dd>{project.clientBusinessName}</dd>
          </div>
          <div>
            <dt>Due date</dt>
            <dd>{project.dueDate || 'Not set'}</dd>
          </div>
          <div>
            <dt>Timezone</dt>
            <dd>{project.timezone}</dd>
          </div>
        </dl>
      </Panel>
      <Panel title="Quick links">
        <div className="project-overview-links">
          <Link to="?tab=checklist">Content request</Link>
          <Link to="?tab=files">Uploaded files</Link>
          {owner && <Link to="?tab=access">Client and team access</Link>}
          {owner && <Link to="?tab=reminders">Email reminders</Link>}
          {project.permissions.canExport && (
            <Link to="?tab=exports">Export approved content</Link>
          )}
          <Link to="?tab=activity">Project activity</Link>
        </div>
      </Panel>
    </div>
  )
}
