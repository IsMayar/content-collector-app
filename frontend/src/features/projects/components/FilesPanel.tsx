import { ProjectFileLibrary } from '@/features/projects/components/ProjectFileLibrary'
import type { Project } from '@/features/projects/types/project.types'
export function FilesPanel({
  root,
  project,
}: {
  root: string
  project: Project
}) {
  return <ProjectFileLibrary root={root} project={project} />
}
