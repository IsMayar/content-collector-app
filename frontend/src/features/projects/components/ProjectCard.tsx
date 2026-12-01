import { ProjectSymbol } from '@/features/projects/components/ProjectSymbol'
import type { ProjectSummary } from '@/features/projects/types/project.types'
import { Link } from 'react-router'

/** Compact project identity used by project tables, preserving existing navigation and markup. */
export function ProjectCard({
  project,
  base,
}: {
  project: ProjectSummary
  base: string
}) {
  return (
    <Link
      className="table-project"
      to={`${base}/projects/${project.id}?tab=checklist`}
    >
      <ProjectSymbol
        type={project.projectType}
        industry={project.templateIndustry}
      />
      <strong>{project.title}</strong>
    </Link>
  )
}
