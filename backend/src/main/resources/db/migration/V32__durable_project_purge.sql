-- Tombstones deliberately outlive the project. Only project-owned foreign keys cascade.
CREATE TABLE collector.project_deletions (
 workspace_id uuid NOT NULL REFERENCES collector.workspaces(id), project_id uuid NOT NULL,
 requested_at timestamptz NOT NULL, purge_after timestamptz NOT NULL,
 state text NOT NULL DEFAULT 'QUEUED' CHECK(state IN ('QUEUED','CLEANING','PURGING','SUCCEEDED')),
 object_manifest jsonb, lease_id uuid, lease_until timestamptz, attempts integer NOT NULL DEFAULT 0,
 available_at timestamptz NOT NULL, failure_code text, completed_at timestamptz,
 PRIMARY KEY(workspace_id,project_id), CHECK(purge_after>=requested_at+interval '30 days')
);
CREATE INDEX project_deletion_dispatch ON collector.project_deletions(available_at) WHERE state<>'SUCCEEDED';

-- Immutable history stays protected during ordinary commands. A scoped, due purge
-- receipt is required even for direct SQL deletes; updates are never exempted.
CREATE FUNCTION collector.project_purge_allowed(w uuid,p uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT 1 FROM collector.project_deletions d WHERE d.workspace_id=w AND d.project_id=p
   AND d.state='PURGING' AND d.purge_after<=CURRENT_TIMESTAMP AND d.lease_until>CURRENT_TIMESTAMP)
$$;
CREATE OR REPLACE FUNCTION collector.reject_initial_snapshot_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' AND collector.project_purge_allowed(OLD.workspace_id,OLD.project_id) THEN RETURN OLD; END IF;
 RAISE EXCEPTION 'Initial project snapshots are immutable' USING ERRCODE='23514';
END $$;
CREATE OR REPLACE FUNCTION collector.reject_submission_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' AND collector.project_purge_allowed(OLD.workspace_id,OLD.project_id) THEN RETURN OLD; END IF;
 RAISE EXCEPTION 'Submitted history is immutable' USING ERRCODE='23514';
END $$;
CREATE OR REPLACE FUNCTION collector.protect_export_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN
   IF collector.project_purge_allowed(OLD.workspace_id,OLD.project_id) THEN RETURN OLD; END IF;
   RAISE EXCEPTION 'Export snapshots are immutable';
 END IF;
 IF ROW(NEW.id,NEW.workspace_id,NEW.project_id,NEW.requested_by_member_id,NEW.format,NEW.project_version,NEW.manifest_json,NEW.partial_acknowledged,NEW.created_at,NEW.expires_at)
 IS DISTINCT FROM ROW(OLD.id,OLD.workspace_id,OLD.project_id,OLD.requested_by_member_id,OLD.format,OLD.project_version,OLD.manifest_json,OLD.partial_acknowledged,OLD.created_at,OLD.expires_at)
 THEN RAISE EXCEPTION 'Export snapshots are immutable'; END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION collector.protect_retained_asset() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' AND collector.project_purge_allowed(OLD.workspace_id,OLD.project_id) THEN RETURN OLD; END IF;
 IF EXISTS(SELECT 1 FROM collector.revision_assets WHERE asset_id=OLD.id) THEN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Submitted assets are retained' USING ERRCODE='23514'; END IF;
  IF NEW.state<>OLD.state OR NEW.canonical_key IS DISTINCT FROM OLD.canonical_key OR NEW.variants_json<>OLD.variants_json OR NEW.sha256 IS DISTINCT FROM OLD.sha256 THEN
   RAISE EXCEPTION 'Submitted asset bytes are immutable' USING ERRCODE='23514';
  END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF; RETURN NEW;
END $$;

-- Resolve constraint names from PostgreSQL, bounded to this explicit ownership graph.
-- Shared customers, templates, members, accounts, usage and billing are excluded.
DO $$
DECLARE c record;
 owned text[] := ARRAY['projects','project_snapshots','sections','items','project_contacts','project_members',
 'answers','file_assets','upload_reservations','submission_revisions','revision_assets','submission_events',
 'review_decisions','comments','item_reopenings','project_lifecycle_events','export_jobs','ai_draft_jobs',
 'reminder_policies','reminder_deliveries','sms_consents','sms_verifications','analytics_events','status_shares',
 'client_sessions','access_tokens','audit_logs'];
BEGIN
 FOR c IN SELECT con.conname,con.conrelid::regclass AS child,pg_get_constraintdef(con.oid) AS definition
   FROM pg_constraint con JOIN pg_class child ON child.oid=con.conrelid JOIN pg_namespace ns ON ns.oid=child.relnamespace
   JOIN pg_class parent ON parent.oid=con.confrelid JOIN pg_namespace pns ON pns.oid=parent.relnamespace
   WHERE con.contype='f' AND ns.nspname='collector' AND pns.nspname='collector'
   AND child.relname=ANY(owned) AND parent.relname=ANY(owned)
 LOOP
   EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I',c.child,c.conname);
   EXECUTE format('ALTER TABLE %s ADD CONSTRAINT %I %s ON DELETE CASCADE',c.child,c.conname,c.definition);
 END LOOP;
END $$;
