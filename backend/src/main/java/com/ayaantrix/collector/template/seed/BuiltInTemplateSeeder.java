package com.ayaantrix.collector.template.seed;

import com.ayaantrix.collector.template.validation.TemplateSchemaValidator;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import java.nio.charset.StandardCharsets;
import java.util.*;

/** One transaction, PostgreSQL transaction advisory lock, append-only deterministic catalog versions. */
@Component
public class BuiltInTemplateSeeder implements ApplicationRunner {
    public static final String RESOURCE="templates/starter_templates.json";
    public static final String REVISION_RESOURCE="templates/starter_templates_v2.json";
    private final JdbcTemplate jdbc;
    private final TemplateSchemaValidator validator;
    private final TransactionTemplate transaction;
    BuiltInTemplateSeeder(JdbcTemplate jdbc, TemplateSchemaValidator validator, PlatformTransactionManager manager) {
        this.jdbc=jdbc; this.validator=validator; transaction=new TransactionTemplate(manager);
    }
    @Override public void run(ApplicationArguments args) { seed(); }
    public static UUID templateId(String key) { return stable("template:"+key); }
    public static UUID versionId(String key, int version) { return stable("version:"+key+":"+version); }
    private static UUID stable(String name) {
        return UUID.nameUUIDFromBytes(("com.ayaantrix.collector:builtin:"+name).getBytes(StandardCharsets.UTF_8));
    }
    public List<JsonNode> originals() { return definitions(RESOURCE,1); }
    public List<JsonNode> revisions() { return definitions(REVISION_RESOURCE,2); }
    private List<JsonNode> definitions(String resource,int expectedVersion) {
        final String source;
        try (var stream=new ClassPathResource(resource).getInputStream()) { source=new String(stream.readAllBytes(),StandardCharsets.UTF_8); }
        catch (java.io.IOException missing) { throw new IllegalStateException("Built-in template resource unavailable."); }
        var root=validator.parse(source);
        if (!root.isObject() || root.size()!=2 || !root.path("catalogVersion").isIntegralNumber()
            || root.path("catalogVersion").asInt()!=expectedVersion || !root.path("templates").isArray() || root.path("templates").size()!=10)
            throw new IllegalStateException("Unsupported built-in catalog envelope.");
        var definitions=new ArrayList<JsonNode>(); var keys=new HashSet<String>();
        for (var template:root.get("templates")) {
            var definition=validator.validate(template);
            if (!keys.add(definition.get("key").asText()) || !definition.path("version").isIntegralNumber() || definition.path("version").asInt()!=expectedVersion)
                throw new IllegalStateException("Invalid built-in catalog identity or version.");
            definitions.add(definition);
        }
        return List.copyOf(definitions);
    }
    public void seed() {
        var originals=originals(); var revisions=revisions(); // Validate both complete batches before writing any row.
        for (int i=0;i<originals.size();i++) {
            var old=originals.get(i); var next=revisions.get(i);
            for (String field:List.of("key","title","projectType","industry"))
                if (!old.get(field).equals(next.get(field))) throw conflict();
        }
        var definitions=new ArrayList<>(originals); definitions.addAll(revisions);
        transaction.executeWithoutResult(status -> {
            jdbc.execute("select pg_advisory_xact_lock(648731920941)");
            for (var d:definitions) {
                String key=d.get("key").asText(); int versionNo=d.get("version").asInt(); UUID id=templateId(key), version=versionId(key,versionNo);
                jdbc.update("""
                    insert into collector.templates(id,template_key,project_type,industry,title,is_builtin,version)
                    values (?,?,?,?,?,true,1) on conflict do nothing
                    """,id,key,d.get("projectType").asText(),d.get("industry").asText(),d.get("title").asText());
                Integer identity=jdbc.queryForObject("""
                    select count(*) from collector.templates where id=? and template_key=? and workspace_id is null
                      and is_builtin and project_type=? and industry=? and title=?
                    """,Integer.class,id,key,d.get("projectType").asText(),d.get("industry").asText(),d.get("title").asText());
                if (identity==null || identity!=1) throw conflict();
                jdbc.update("""
                    insert into collector.template_versions(id,template_id,version_no,schema_version,definition)
                    values (?,?,?,1,?::jsonb) on conflict do nothing
                    """,version,id,versionNo,d.toString());
                Integer matches=jdbc.queryForObject("""
                    select count(*) from collector.template_versions where id=? and template_id=?
                      and version_no=? and schema_version=1 and definition=?::jsonb
                    """,Integer.class,version,id,versionNo,d.toString());
                if (matches==null || matches!=1) throw conflict();
            }
        });
    }
    private static IllegalStateException conflict() {
        return new IllegalStateException("Published built-in catalog conflicts with packaged version. No seed data was overwritten.");
    }
}
