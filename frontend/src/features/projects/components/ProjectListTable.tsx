import { ArrowRight, CalendarDays } from 'lucide-react'
import { Link } from 'react-router'
import { ProjectSymbol } from './ProjectSymbol'
import type {
  Progress,
  ProjectSummary,
} from '@/features/projects/types/project.types'
import { projectTypes } from '@/features/projects/types/projectOptions'
import './ProjectListTable.css'

function ProjectProgress({ progress }: { progress: Progress }) {
  const { requiredTotal, submittedRequired, approvedRequired } = progress
  const submitted = requiredTotal
    ? Math.min(100, Math.max(0, (submittedRequired / requiredTotal) * 100))
    : 0
  const approved = requiredTotal
    ? Math.min(submitted, Math.max(0, (approvedRequired / requiredTotal) * 100))
    : 0

  return (
    <div className="pl-progress">
      <div className="pl-progress-label">
        <span>
          {submittedRequired}/{requiredTotal} submitted
        </span>
        <span aria-hidden="true">·</span>
        <span>
          {approvedRequired}/{requiredTotal} approved
        </span>
      </div>
      <div className="pl-progress-bottom">
        <div
          className="pl-progress-track"
          role="progressbar"
          aria-label="Required content submitted"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(submitted)}
          aria-valuetext={`${submittedRequired} of ${requiredTotal} submitted; ${approvedRequired} approved`}
        >
          <span
            className="pl-progress-approved"
            style={{ width: `${approved}%` }}
          />
          <span
            className="pl-progress-submitted"
            style={{ width: `${submitted - approved}%` }}
          />
        </div>
        <span className="pl-percent">{Math.round(submitted)}%</span>
      </div>
    </div>
  )
}

export function ProjectListTable({
  projects,
  base,
}: {
  projects: ProjectSummary[]
  base: string
}) {
  const today = new Date().toISOString().slice(0, 10)

  return (
    <div className="pl-table-wrap">
      <table className="pl-table" aria-label="Projects">
        <thead>
          <tr>
            <th scope="col">Project</th>
            <th scope="col">Client</th>
            <th scope="col">Due date</th>
            <th scope="col">Progress</th>
            <th scope="col">Status</th>
            <th scope="col">Action</th>
          </tr>
        </thead>
        <tbody>
          {projects.map((project) => {
            const path = `${base}/projects/${project.id}`
            const review =
              ['ACTIVE', 'PAUSED'].includes(project.state) &&
              project.progress.submittedRequired >
                project.progress.approvedRequired
            const type = projectTypes.find(
              (entry) => entry.value === project.projectType,
            )?.label
            const statusKey = project.state.toLowerCase()
            const state = statusKey.replaceAll('_', ' ')

            return (
              <tr key={project.id}>
                <td>
                  <Link
                    className="pl-identity"
                    aria-label={project.title}
                    to={path + '?tab=checklist'}
                  >
                    <ProjectSymbol
                      type={project.projectType}
                      industry={project.templateIndustry}
                    />
                    <span className="pl-identity-text">
                      <strong>{project.title}</strong>
                      <small>{type}</small>
                    </span>
                  </Link>
                </td>
                <td>{project.clientBusinessName}</td>
                <td>
                  <div className="pl-date">
                    <CalendarDays size={15} aria-hidden="true" />
                    {project.dueDate
                      ? new Date(project.dueDate + 'T12:00:00').toLocaleDateString(
                          'en-US',
                          {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          },
                        )
                      : 'No due date'}
                  </div>
                  {project.state === 'ACTIVE' &&
                    project.dueDate &&
                    project.dueDate < today && (
                      <small className="pl-overdue">Overdue</small>
                    )}
                </td>
                <td>
                  <ProjectProgress progress={project.progress} />
                </td>
                <td>
                  <span className={'pl-status pl-status-' + statusKey}>
                    {state}
                  </span>
                </td>
                <td>
                  <Link
                    className="pl-action"
                    aria-label={`Open ${project.title}`}
                    to={path + (review ? '?tab=review' : '?tab=checklist')}
                  >
                    {review ? 'Review' : 'Open'}
                    <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
