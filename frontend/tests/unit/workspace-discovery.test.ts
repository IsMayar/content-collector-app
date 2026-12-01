import { expect, it } from 'vitest'
import { dashboardProjects } from '@/features/workspace/pages/dashboardProjects'
import { filterTemplates } from '@/features/templates/pages/filterTemplates'
import type { ProjectSummary } from '@/features/projects/types/project.types'
import type { TemplateCardData } from '@/features/templates/types/template.types'

function project(
  id: string,
  state: ProjectSummary['state'],
  submitted: number,
  approved: number,
  updatedAt: string,
): ProjectSummary {
  return {
    id,
    workspaceId: 'workspace',
    title: id,
    clientBusinessName: 'Client',
    projectType: 'WEBSITE',
    state,
    dueDate: '2027-01-01',
    timezone: 'UTC',
    updatedAt,
    progress: {
      requiredTotal: 5,
      submittedRequired: submitted,
      approvedRequired: approved,
      clientActionRequired: 1,
      optionalApproved: 0,
    },
  }
}
it('prioritizes actionable projects and sorts recent projects by update time', () => {
  const projects = [
    project('active', 'ACTIVE', 4, 1, '2026-11-01'),
    project('completed', 'COMPLETED', 4, 1, '2026-11-04'),
    project('paused', 'PAUSED', 3, 1, '2026-11-03'),
    project('approved', 'ACTIVE', 3, 3, '2026-11-02'),
  ]
  const result = dashboardProjects(projects)
  expect(result.review.map((p) => p.id)).toEqual(['active', 'paused'])
  expect(result.waiting).toBe(5)
  expect(result.recent.map((p) => p.id)).toEqual([
    'completed',
    'paused',
    'approved',
    'active',
  ])
  expect(projects[0].id).toBe('active')
})
it('combines case-insensitive template search, project type and industry', () => {
  const templates: TemplateCardData[] = [
    {
      id: '1',
      versionId: 'v1',
      title: 'Dental Website',
      industry: 'HEALTH_CARE',
      projectType: 'WEBSITE',
      isBuiltin: true,
      version: 1,
    },
    {
      id: '2',
      versionId: 'v2',
      title: 'Clinic App',
      industry: 'HEALTH_CARE',
      projectType: 'MOBILE_APP',
      isBuiltin: true,
      version: 1,
    },
  ]
  expect(
    filterTemplates(templates, ' health care ', 'WEBSITE', 'HEALTH_CARE').map(
      (t) => t.id,
    ),
  ).toEqual(['1'])
  expect(filterTemplates(templates, 'missing', '', '')).toEqual([])
})
