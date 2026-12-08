import type { Assignment } from '@/features/projects/types/project.types'
import { useData } from '@/services/api/resourceApi'
import type { Member } from '@/features/workspace/types/workspace.types'
import type { Paged } from '@/shared/types/common.types'

export function useAssignments(projectRoot: string) {
  return useData<{ data: Assignment[] }>(`${projectRoot}/assignments`)
}

interface AssignmentCandidate {
  member: Member
  assignment: Assignment | null
}

interface AssignmentCandidatePage extends Paged<AssignmentCandidate> {
  eligibleCount: number
  assignedCount: number
}

export function useAssignmentCandidates(
  root: string,
  owner: boolean,
  page: number,
  includeAvailable: boolean,
  search: string,
) {
  const query = useData<AssignmentCandidatePage>(
    `${root}/assignments?candidatePage=${page}&candidateSize=25&includeAvailable=${includeAvailable}&q=${encodeURIComponent(search.trim())}`,
    { skip: !owner },
  )
  const data = query.currentData as AssignmentCandidatePage | undefined
  return {
    ...query,
    data,
    isLoading: query.isLoading || (query.isFetching && !data),
  }
}
