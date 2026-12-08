-- Bound reminder lease recovery and support scoped queue / recipient lookups.
CREATE INDEX reminder_expired_lease_idx
    ON collector.reminder_deliveries(lease_until,id)
    WHERE state='SENDING';
CREATE INDEX reminder_queued_project_idx
    ON collector.reminder_deliveries(workspace_id,project_id,due_at,id)
    WHERE state='QUEUED';
CREATE INDEX reminder_recent_recipient_idx
    ON collector.reminder_deliveries(workspace_id,recipient_key,sent_at)
    WHERE state NOT IN ('CANCELLED','SUPPRESSED');
