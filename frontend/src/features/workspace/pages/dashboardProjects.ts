import type { ProjectSummary } from '@/features/projects/types/project.types'

export function pendingRequired(project: ProjectSummary) {
  return Math.max(
    0,
    project.progress.submittedRequired - project.progress.approvedRequired,
  )
}

export function dashboardProjects(projects: ProjectSummary[]) {
  const active = projects.filter((project) => project.state === 'ACTIVE')
  const review = projects
    .filter(
      (project) =>
        (project.state === 'ACTIVE' || project.state === 'PAUSED') &&
        pendingRequired(project) > 0,
    )
    .sort(
      (a, b) =>
        a.dueDate.localeCompare(b.dueDate) ||
        pendingRequired(b) - pendingRequired(a),
    )
  return {
    active,
    review,
    recent: [...projects].sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt),
    ),
    clientAction: active.filter(
      (project) => project.progress.clientActionRequired > 0,
    ).length,
    waiting: review.reduce(
      (count, project) => count + pendingRequired(project),
      0,
    ),
  }
}
