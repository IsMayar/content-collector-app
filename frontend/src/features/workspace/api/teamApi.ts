import { useData } from '@/services/api/resourceApi'
import type {
  InviteSummary,
  Member,
  WorkspaceDetail,
} from '@/features/workspace/types/workspace.types'
import type { Paged } from '@/shared/types/common.types'
export interface TeamResponse {
  data: Member[]
  page?: Paged<Member>['page']
  invitationPage?: Paged<InviteSummary>['page']
  pendingInvites: InviteSummary[]
  seatUsage?: { limit: number | null; active: number; reserved: number }
}
export function useTeam(
  workspaceId: string,
  owner = true,
  page?: number,
  invitePage?: number,
) {
  const root = `workspaces/${workspaceId}/members`
  return useData<TeamResponse>(
    page === undefined
      ? root
      : `${root}?page=${page}&size=25${invitePage === undefined ? '' : `&invitePage=${invitePage}&inviteSize=25`}`,
    { skip: !owner },
  )
}
export function useTeamEntitlements(workspaceId: string, owner = true) {
  return useData<WorkspaceDetail>(`workspaces/${workspaceId}`, { skip: !owner })
}
