package com.ayaantrix.collector.analytics.repository;

import com.ayaantrix.collector.analytics.dto.ActivityDtos.*;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.*;

import java.util.*;

@Repository
@Transactional(propagation = Propagation.MANDATORY)
public class ActivityRepository {
    private final JdbcTemplate jdbc;

    public ActivityRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // Deliberately project only fixed metadata, never metadata_json, names, comments or answers.
    public Activity read(UUID w, UUID p, int page, int size) {
        var rows =
                jdbc.query(
                        "select a.id,a.action,a.resource_kind,a.resource_id,a.actor_kind,a.created_at,photo.png actor_photo from"
                            + " collector.audit_logs a left join collector.user_profile_images photo"
                            + " on a.actor_kind='USER' and photo.user_id=a.actor_id and exists"
                            + " (select 1 from collector.workspace_members m where m.workspace_id=a.workspace_id"
                            + " and m.user_id=a.actor_id and m.state='ACTIVE')"
                            + " where a.workspace_id=? and a.project_id=? order by"
                            + " a.created_at desc,a.id desc limit ? offset ?",
                        (r, n) ->
                                new SafeAuditEvent(
                                        r.getObject("id", UUID.class),
                                        r.getString("action"),
                                        r.getString("resource_kind"),
                                        r.getObject("resource_id", UUID.class),
                                        switch (r.getString("actor_kind")) {
                                            case "USER" -> "Agency member";
                                            case "CLIENT" -> "Client";
                                            default -> "System";
                                        },
                                        r.getTimestamp("created_at").toInstant(),
                                        r.getBytes("actor_photo") == null ? null : Base64.getEncoder().encodeToString(r.getBytes("actor_photo"))),
                        w,
                        p,
                        size,
                        (long) page * size);
        return new Activity(
                rows,
                new Page(
                        page,
                        size,
                        jdbc.queryForObject(
                                "select count(*) from collector.audit_logs where workspace_id=? and"
                                    + " project_id=?",
                                Long.class,
                                w,
                                p)));
    }
}
