package com.ayaantrix.collector.project.repository;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.json.JsonMapper;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;

@Repository
public class ProjectDeletionRepository {
    public record Job(UUID workspace,UUID project,UUID lease) {}
    public record ObjectKey(boolean staging,String key) {}
    private final JdbcTemplate jdbc;
    private final JsonMapper json;
    public ProjectDeletionRepository(JdbcTemplate jdbc,JsonMapper json) { this.jdbc=jdbc;this.json=json; }
    public Optional<Job> claim(Instant now) {
        UUID lease=UUID.randomUUID();
        return jdbc.query("""
            with candidate as (select workspace_id,project_id from collector.project_deletions
              where state in ('QUEUED','CLEANING') and purge_after<=? and available_at<=?
                and (lease_until is null or lease_until<=?) order by available_at,project_id for update skip locked limit 1)
            update collector.project_deletions d set state='CLEANING',lease_id=?,lease_until=?,attempts=attempts+1
            from candidate c where d.workspace_id=c.workspace_id and d.project_id=c.project_id
            returning d.workspace_id,d.project_id
            """,(rs,n)->new Job(rs.getObject(1,UUID.class),rs.getObject(2,UUID.class),lease),
                Timestamp.from(now),Timestamp.from(now),Timestamp.from(now),lease,Timestamp.from(now.plusSeconds(600))).stream().findFirst();
    }
    private void scope(Job j) {
        jdbc.queryForObject("select id from collector.workspaces where id=? for update",UUID.class,j.workspace());
        jdbc.queryForObject("select id from collector.projects where workspace_id=? and id=? and state='DELETION_PENDING' for update",UUID.class,j.workspace(),j.project());
    }
    public List<ObjectKey> manifest(Job j) {
        scope(j);
        String previous=jdbc.queryForObject("select object_manifest::text from collector.project_deletions where workspace_id=? and project_id=? and lease_id=? for update",String.class,j.workspace(),j.project(),j.lease());
        if(previous!=null)return json.readValue(previous,new tools.jackson.core.type.TypeReference<List<ObjectKey>>() {});
        var keys=new LinkedHashSet<ObjectKey>();
        jdbc.query("select staging_key,canonical_key,object_keys_json::text,variants_json::text from collector.file_assets where workspace_id=? and project_id=?",(RowCallbackHandler) rs->{
            keys.add(new ObjectKey(true,rs.getString(1)));
            if(rs.getString(2)!=null)keys.add(new ObjectKey(false,rs.getString(2)));
            for(var key:json.readTree(rs.getString(3)))keys.add(new ObjectKey(false,key.asString()));
            for(var key:json.readTree(rs.getString(4)))keys.add(new ObjectKey(false,key.asString()));
        },j.workspace(),j.project());
        jdbc.queryForList("select object_key from collector.export_jobs where workspace_id=? and project_id=? and object_key is not null",String.class,j.workspace(),j.project())
                .forEach(key->keys.add(new ObjectKey(false,key)));
        jdbc.query("select id,format from collector.export_jobs where workspace_id=? and project_id=?",(RowCallbackHandler) rs->{
            for(int attempt=1;attempt<=3;attempt++)keys.add(new ObjectKey(false,"exports/"+j.workspace()+"/"+j.project()+"/"+rs.getObject(1,UUID.class)+"/attempt-"+attempt+com.ayaantrix.collector.export.service.ExportService.extension(rs.getString(2))));
        },j.workspace(),j.project());
        for(var object:keys) {
            String scope=j.workspace()+"/"+j.project()+"/";
            if(object.key()==null || !(object.staging()?object.key().startsWith("staging/"+scope):
                    object.key().startsWith("objects/"+scope) || object.key().startsWith("exports/"+scope)))
                throw new IllegalStateException("Object scope does not match deletion request.");
        }
        var result=List.copyOf(keys);
        jdbc.update("update collector.project_deletions set object_manifest=?::jsonb where workspace_id=? and project_id=? and lease_id=?",json.writeValueAsString(result),j.workspace(),j.project(),j.lease());
        return result;
    }
    public boolean renew(Job j,Instant now) {
        return jdbc.update("update collector.project_deletions set lease_until=? where workspace_id=? and project_id=? and state='CLEANING' and lease_id=? and lease_until>?",Timestamp.from(now.plusSeconds(600)),j.workspace(),j.project(),j.lease(),Timestamp.from(now))==1;
    }
    public void finish(Job j,Instant now) {
        scope(j);
        if(jdbc.update("update collector.project_deletions set state='PURGING' where workspace_id=? and project_id=? and state='CLEANING' and lease_id=? and lease_until>?",j.workspace(),j.project(),j.lease(),Timestamp.from(now))!=1)
            throw new IllegalStateException("Deletion lease expired.");
        // Outbox payloads carry capability references rather than a foreign key.
        jdbc.update("delete from collector.outbox_jobs where payload_json->>'tokenId' in (select id::text from collector.access_tokens where workspace_id=? and project_id=?)",j.workspace(),j.project());
        jdbc.update("delete from collector.email_webhook_events where provider_id in (select provider_id from collector.reminder_deliveries where workspace_id=? and project_id=?)",j.workspace(),j.project());
        jdbc.update("delete from collector.sms_events where workspace_id=? and project_id=?",j.workspace(),j.project());
        jdbc.update("delete from collector.idempotency_records where workspace_id=? and (route_key like ? or route_key like ? or route_key in (?,?,?) or response_json->>'id'=? or response_json->'project'->>'id'=?)",j.workspace(),"projects/"+j.project()+"/%","%/projects/"+j.project()+"/%","reminder-send:"+j.project(),"status-share:"+j.project(),"sms-verification:"+j.project(),j.project().toString(),j.project().toString());
        // Release only this project's outstanding AI reservations; historical usage stays billed.
        jdbc.update("""
            update collector.usage_periods u set ai_drafts_reserved=u.ai_drafts_reserved-r.count,
              ai_reserved_microusd=u.ai_reserved_microusd-r.cost from
              (select period_id,count(*)::int count,sum(reserved_microusd) cost from collector.ai_draft_jobs
               where workspace_id=? and project_id=? and state in ('QUEUED','RUNNING') group by period_id) r
            where u.workspace_id=? and u.id=r.period_id
            """,j.workspace(),j.project(),j.workspace());
        jdbc.update("delete from collector.projects where workspace_id=? and id=? and state='DELETION_PENDING'",j.workspace(),j.project());
        jdbc.update("""
            update collector.workspaces w set storage_used_bytes=(select coalesce(sum(retained_bytes),0) from collector.file_assets where workspace_id=w.id),
              storage_reserved_bytes=(select coalesce(sum(reserved_bytes),0) from collector.upload_reservations where workspace_id=w.id and released_at is null) where id=?
            """,j.workspace());
        jdbc.update("update collector.project_deletions set state='SUCCEEDED',completed_at=?,lease_id=null,lease_until=null,object_manifest=null,failure_code=null where workspace_id=? and project_id=? and lease_id=?",Timestamp.from(now),j.workspace(),j.project(),j.lease());
    }
    public void retry(Job j,Instant now) {
        jdbc.update("update collector.project_deletions set state='CLEANING',failure_code='CLEANUP_RETRY',available_at=?,lease_id=null,lease_until=null where workspace_id=? and project_id=? and lease_id=?",Timestamp.from(now.plusSeconds(300)),j.workspace(),j.project(),j.lease());
    }
    public Optional<Map<String,Object>> status(UUID workspace,UUID project) {
        return jdbc.query("select state,requested_at,purge_after,completed_at,failure_code from collector.project_deletions where workspace_id=? and project_id=?",(rs,n)->{
            var value=new LinkedHashMap<String,Object>();
            value.put("state",rs.getString(1));value.put("requestedAt",rs.getTimestamp(2).toInstant());
            value.put("purgeAfter",rs.getTimestamp(3).toInstant());
            value.put("completedAt",rs.getTimestamp(4)==null?null:rs.getTimestamp(4).toInstant());
            value.put("failureCode",rs.getString(5));
            return (Map<String,Object>)value;
        },workspace,project).stream().findFirst();
    }
}
