package com.ayaantrix.collector.project.repository;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;

@Repository
public class ProjectLifecycleRepository {
    private final JdbcTemplate jdbc;
    private final com.ayaantrix.collector.clientaccess.repository.ClientAccessRepository grants;

    public ProjectLifecycleRepository(
            JdbcTemplate jdbc,
            com.ayaantrix.collector.clientaccess.repository.ClientAccessRepository grants) {
        this.jdbc = jdbc;
        this.grants = grants;
    }

    public boolean contact(UUID w, UUID p, Instant now) {
        return Boolean.TRUE.equals(
                jdbc.queryForObject(
                        "select exists(select 1 from collector.project_contacts where"
                            + " workspace_id=? and project_id=? and state='ACTIVE' and"
                            + " access_expires_at>?)",
                        Boolean.class,
                        w,
                        p,
                        Timestamp.from(now)));
    }

    public boolean opened(UUID w, UUID p, UUID i, UUID r) {
        return Boolean.TRUE.equals(
                jdbc.queryForObject(
                        "select exists(select 1 from collector.item_reopenings where workspace_id=?"
                            + " and project_id=? and item_id=? and revision_id=?) or exists(select"
                            + " 1 from collector.review_decisions where workspace_id=? and"
                            + " project_id=? and item_id=? and revision_id=? and"
                            + " decision='REQUEST_CHANGES')",
                        Boolean.class,
                        w,
                        p,
                        i,
                        r,
                        w,
                        p,
                        i,
                        r));
    }

    public void opening(UUID w, UUID p, UUID i, UUID r, UUID member, String reason, Instant now) {
        jdbc.update(
                "insert into"
                    + " collector.item_reopenings(workspace_id,project_id,item_id,revision_id,opened_by_member_id,reason,created_at)"
                    + " values(?,?,?,?,?,?,?)",
                w,
                p,
                i,
                r,
                member,
                reason,
                Timestamp.from(now));
    }

    public void stopInvitations(UUID w, UUID p, Instant now) {
        jdbc.query(
                        "select id from collector.project_contacts where workspace_id=? and"
                            + " project_id=?",
                        (rs, n) -> rs.getObject(1, UUID.class),
                        w,
                        p)
                .forEach(
                        id -> {
                            grants.contact(w, p, id)
                                    .ifPresent(g -> grants.revokeInvitations(g, now));
                        });
    }

    public void revokeProjectAccess(UUID w, UUID p, Instant now) {
        stopInvitations(w, p, now);
        jdbc.update("update collector.project_contacts set state='REVOKED', revoked_at=?, updated_at=? where workspace_id=? and project_id=? and state='ACTIVE'", Timestamp.from(now), Timestamp.from(now), w, p);
        jdbc.update("update collector.client_sessions set revoked_at=? where workspace_id=? and project_id=? and revoked_at is null", Timestamp.from(now), w, p);
        jdbc.update("update collector.reminder_policies set enabled=false,paused=true,updated_at=? where workspace_id=? and project_id=?",Timestamp.from(now),w,p);
        jdbc.update("update collector.reminder_deliveries set state='CANCELLED',encrypted_payload=null,lease_id=null,lease_until=null,updated_at=? where workspace_id=? and project_id=? and state in ('QUEUED','FAILED')",Timestamp.from(now),w,p);
        jdbc.update("update collector.status_shares set revoked_at=? where workspace_id=? and project_id=? and revoked_at is null",Timestamp.from(now),w,p);
        jdbc.update("insert into collector.project_deletions(workspace_id,project_id,requested_at,purge_after,available_at) values(?,?,?, ?,?) on conflict do nothing",w,p,Timestamp.from(now),Timestamp.from(now.plus(java.time.Duration.ofDays(30))),Timestamp.from(now.plus(java.time.Duration.ofDays(30))));
    }

    public void transition(
            UUID w,
            UUID p,
            UUID member,
            String action,
            String from,
            String to,
            long version,
            String reason,
            Instant now) {
        jdbc.update(
                "insert into"
                    + " collector.project_lifecycle_events(workspace_id,project_id,actor_member_id,action,from_state,to_state,project_version,reason,occurred_at)"
                    + " values(?,?,?,?,?,?,?,?,?)",
                w,
                p,
                member,
                action,
                from,
                to,
                version,
                reason,
                Timestamp.from(now));
    }
}
