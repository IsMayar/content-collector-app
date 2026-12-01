package com.ayaantrix.collector.workspace.repository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;
@Repository
public class WorkspaceDeletionRequestRepository {
    private final JdbcTemplate jdbc;
    public WorkspaceDeletionRequestRepository(JdbcTemplate jdbc){this.jdbc=jdbc;}
    public Optional<Map<String,Object>> status(UUID workspace) {
        return jdbc.query("select state,delete_after from collector.workspace_deletion_requests where workspace_id=?",(rs,n)->Map.<String,Object>of("state",rs.getString(1),"deleteAfter",rs.getTimestamp(2).toInstant()),workspace).stream().findFirst();
    }
    public boolean unsettledBilling(UUID workspace,Instant now) {
        return Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from collector.billing_plan_changes where workspace_id=? and state in ('REQUESTED','SCHEDULED')) or exists(select 1 from collector.billing_operations where workspace_id=? and (lease_until>? or url_expires_at>?))",Boolean.class,workspace,workspace,Timestamp.from(now),Timestamp.from(now)));
    }
    public void request(UUID workspace,UUID actor,Instant now) {
        jdbc.update("insert into collector.workspace_deletion_requests(workspace_id,requested_by,requested_at,delete_after) values(?,?,?,?)",workspace,actor,Timestamp.from(now),Timestamp.from(now.plusSeconds(30L*86400)));
        jdbc.update("update collector.access_tokens set revoked_at=?,updated_at=? where workspace_id=? and revoked_at is null",Timestamp.from(now),Timestamp.from(now),workspace);
        jdbc.update("update collector.client_sessions set revoked_at=? where workspace_id=? and revoked_at is null",Timestamp.from(now),workspace);
        jdbc.update("update collector.outbox_jobs set state='SUCCEEDED',encrypted_payload=null,lease_owner=null,lease_expires_at=null,last_error_code='WORKSPACE_DELETION_REQUESTED',updated_at=? where state in ('QUEUED','FAILED') and payload_json->>'tokenId' in (select id::text from collector.access_tokens where workspace_id=?)",Timestamp.from(now),workspace);
        jdbc.update("update collector.reminder_policies set enabled=false,paused=true,updated_at=? where workspace_id=?",Timestamp.from(now),workspace);
        jdbc.update("update collector.reminder_deliveries set state='CANCELLED',encrypted_payload=null,lease_id=null,lease_until=null,updated_at=? where workspace_id=? and state in ('QUEUED','FAILED')",Timestamp.from(now),workspace);
        jdbc.update("update collector.status_shares set revoked_at=? where workspace_id=? and revoked_at is null",Timestamp.from(now),workspace);
    }
}
