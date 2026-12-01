CREATE TABLE collector.workspace_deletion_requests (
 workspace_id uuid PRIMARY KEY REFERENCES collector.workspaces(id),
 requested_by uuid NOT NULL REFERENCES collector.users(id),
 requested_at timestamptz NOT NULL,delete_after timestamptz NOT NULL,
 state text NOT NULL DEFAULT 'PENDING_RETENTION_REVIEW' CHECK(state='PENDING_RETENTION_REVIEW'),
 CHECK(delete_after>=requested_at+interval '30 days')
);
