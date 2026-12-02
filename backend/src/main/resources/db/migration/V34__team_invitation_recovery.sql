CREATE TABLE collector.team_invitation_recovery (
 id uuid PRIMARY KEY,
 workspace_id uuid NOT NULL REFERENCES collector.workspaces(id) ON DELETE CASCADE,
 source_invitation_id uuid NOT NULL UNIQUE,
 requester_id uuid NOT NULL REFERENCES collector.users(id),
 email_normalized text NOT NULL,
 state text NOT NULL CHECK(state IN ('PENDING','APPROVED','REJECTED')),
 requested_at timestamptz NOT NULL,
 decided_at timestamptz,
 decided_by uuid REFERENCES collector.users(id),
 FOREIGN KEY(workspace_id,source_invitation_id) REFERENCES collector.workspace_invitations(workspace_id,id) ON DELETE CASCADE,
 CHECK ((state='PENDING' AND decided_at IS NULL AND decided_by IS NULL) OR (state<>'PENDING' AND decided_at IS NOT NULL AND decided_by IS NOT NULL))
);
CREATE UNIQUE INDEX team_recovery_pending ON collector.team_invitation_recovery(workspace_id,email_normalized) WHERE state='PENDING';
