package com.ayaantrix.collector.template;

import com.ayaantrix.collector.CollectorApplication;
import com.ayaantrix.collector.auth.entity.UserAccount;
import com.ayaantrix.collector.auth.repository.UserAccountRepository;
import com.ayaantrix.collector.auth.security.*;
import com.ayaantrix.collector.auth.service.AgencySessions;
import com.ayaantrix.collector.auth.dto.LoginRequest;
import com.ayaantrix.collector.common.error.ApiException;
import com.ayaantrix.collector.common.web.RequestTraceFilter;
import com.ayaantrix.collector.template.seed.BuiltInTemplateSeeder;
import com.ayaantrix.collector.template.service.TemplateCatalogService;
import com.ayaantrix.collector.template.repository.TemplateCatalogRepository;
import com.ayaantrix.collector.workspace.entity.*;
import com.ayaantrix.collector.workspace.dto.WorkspaceDtos;
import com.ayaantrix.collector.workspace.service.WorkspaceService;
import com.ayaantrix.collector.workspace.repository.WorkspaceMemberRepository;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.junit.jupiter.*;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;
import java.nio.file.Path;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import java.util.function.Supplier;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@Testcontainers @TestInstance(TestInstance.Lifecycle.PER_CLASS)
class TemplateCatalogTests {
    @Container static final PostgreSQLContainer POSTGRES=new PostgreSQLContainer(DockerImageName.parse(
        "docker.io/library/postgres:18-alpine@sha256:77f585114c32fbca283dc835b0596f4e52b51b4c6662d7810b2f4084f60a1873").asCompatibleSubstituteFor("postgres"));
    @TempDir static Path directory;
    static final String PASSWORD="synthetic template test password";
    static final String KEY="website.plumber";
    static final UUID VERSION=BuiltInTemplateSeeder.versionId(KEY,1);
    record Actor(UUID id,String access,Jwt jwt){@Override public String toString(){return "SyntheticActor[redacted]";}}
    record Tenant(Actor actor,UUID workspace) {String root(){return "/api/v1/workspaces/"+workspace;}}
    // Catalog authorization tests do not exercise elapsed time. Keep fixture sessions
    // independent of host clock adjustments, like the existing project integration fixtures.
    @org.springframework.context.annotation.Configuration(proxyBeanMethods=false)
    static class Configuration {
        @org.springframework.context.annotation.Bean @org.springframework.context.annotation.Primary
        java.time.Clock catalogClock() {
            return java.time.Clock.fixed(Instant.parse("2026-11-01T00:00:00Z"), java.time.ZoneOffset.UTC);
        }
    }
    private ConfigurableApplicationContext context;private SigningKeyFixture keys;
    private JdbcTemplate jdbc;private JsonMapper json;private MockMvc mvc;private String hash;
    @BeforeAll void start() throws Exception { keys=SigningKeyFixture.create(directory,"catalog-test");open();hash=context.getBean(PasswordEncoder.class).encode(PASSWORD); }
    ConfigurableApplicationContext start(String url){
        return new SpringApplicationBuilder(CollectorApplication.class,Configuration.class).profiles("test").run(
            "--server.port=0","--spring.datasource.url="+url,"--spring.datasource.username="+POSTGRES.getUsername(),"--spring.datasource.password="+POSTGRES.getPassword(),
            "--collector.jwt.private-key="+keys.privateFile(),"--collector.jwt.public-keys="+keys.publicFile(),"--collector.jwt.key-id="+keys.kid(),
            "--collector.jwt.issuer=https://catalog.test","--collector.jwt.audience=collector-api","--collector.auth.token-hash-pepper="+Base64.getEncoder().encodeToString(new byte[32]),
            "--collector.delivery.worker-enabled=false");
    }
    void open(){
        context=start(POSTGRES.getJdbcUrl());jdbc=context.getBean(JdbcTemplate.class);json=context.getBean(JsonMapper.class);
        mvc=MockMvcBuilders.webAppContextSetup((WebApplicationContext)context).apply(springSecurity()).addFilters(context.getBean(RequestTraceFilter.class)).build();
    }
    @AfterAll void stop(){if(context!=null)context.close();}
    @AfterEach void clear(){SecurityContextHolder.clearContext();}
    Actor actor(){
        String email="catalog-"+UUID.randomUUID()+"@example.test";
        var user=new UserAccount(email,"Synthetic User",hash,Instant.now());user.markVerified(Instant.now());context.getBean(UserAccountRepository.class).saveAndFlush(user);
        var issued=context.getBean(AgencySessions.class).login(new LoginRequest(email,PASSWORD));
        return new Actor(user.getId(),issued.accessToken(),context.getBean(AccessTokens.class).decode(issued.accessToken()));
    }
    <T>T as(Actor actor,Supplier<T> operation){
        var previous=SecurityContextHolder.getContext();var security=SecurityContextHolder.createEmptyContext();
        security.setAuthentication(new JwtAuthenticationToken(actor.jwt(),List.of()));SecurityContextHolder.setContext(security);
        try{return operation.get();}finally{SecurityContextHolder.setContext(previous);}
    }
    Tenant tenant(){var a=actor();return new Tenant(a,as(a,()->context.getBean(WorkspaceService.class).create(new WorkspaceDtos.Create("Catalog studio","UTC",null))).id());}
    BuiltInTemplateSeeder seed(){return context.getBean(BuiltInTemplateSeeder.class);}
    TemplateCatalogService service(){return context.getBean(TemplateCatalogService.class);}
    String bearer(Tenant t){return "Bearer "+t.actor().access();}
    TransactionTemplate tx(){return new TransactionTemplate(context.getBean(PlatformTransactionManager.class));}
    long count(String table){return jdbc.queryForObject("select count(*) from collector."+table+" where "+(table.equals("templates")?"is_builtin":"template_id in (select id from collector.templates where is_builtin)"),Long.class);}

    @Test void cleanMigrationHibernateAndAllStoredDefinitionsMatchOriginals() {
        assertThat(context.getBean(Flyway.class).validateWithResult().validationSuccessful).isTrue();
        assertThat(context.getBean(Flyway.class).info().applied()).hasSize(35);
        assertThat(context.getBean(Flyway.class).info().pending()).isEmpty();
        assertThat(context.getEnvironment().getProperty("spring.jpa.hibernate.ddl-auto")).isEqualTo("validate");
        assertThat(count("templates")).isEqualTo(40);assertThat(count("template_versions")).isEqualTo(52);
        var tenant=tenant();
        for(var original:seed().catalogDefinitions()){
            String key=original.get("key").asText();var version=BuiltInTemplateSeeder.versionId(key,original.get("version").asInt());
            assertThat(as(tenant.actor(),()->service().read(tenant.workspace(),version)).definition()).isEqualTo(original);
            assertThat(jdbc.queryForObject("select template_key from collector.templates where id=?",String.class,BuiltInTemplateSeeder.templateId(key))).isEqualTo(key);
        }
    }
    @Test void revisedCatalogIsCurrentAndHistoricalVersionsRemainReadable() {
        var t=tenant();
        var current=as(t.actor(),()->service().list(t.workspace(),null,null)).data();
        assertThat(current).hasSize(40);
        for(var definition:seed().revisions()) {
            String key=definition.get("key").asText();
            UUID id=BuiltInTemplateSeeder.versionId(key,2);
            assertThat(current).anySatisfy(summary->{assertThat(summary.versionId()).isEqualTo(id);assertThat(summary.version()).isEqualTo(2);});
            assertThat(as(t.actor(),()->service().read(t.workspace(),id)).definition()).isEqualTo(definition);
            for(var section:definition.get("sections")) for(var question:section.get("items"))
                assertThat(question.get("label").asText().toLowerCase(Locale.ROOT)).doesNotContain("headline","action label","empty-state","notification copy");
        }
    }
    @Test void essentialWebsiteReleaseHasMeaningfulContentAndCorrectVersionAndIcons() {
        var t=tenant();
        var expected=Map.of("website.general-business","briefcase-business",
            "website.ecommerce","shopping-cart","website.construction","hard-hat",
            "website.healthcare","stethoscope","website.portfolio","user-round",
            "website.education","graduation-cap","website.nonprofit","hand-heart",
            "website.trucking-logistics","truck","website.home-improvement","paint-roller",
            "website.landing-page","megaphone");
        var current=as(t.actor(),()->service().list(t.workspace(),null,null)).data();
        int sections=0,items=0;
        for(var entry:expected.entrySet()) {
            int version=Set.of("website.ecommerce","website.construction").contains(entry.getKey())?2:1;
            UUID id=BuiltInTemplateSeeder.versionId(entry.getKey(),version);
            var summary=current.stream().filter(v->v.versionId().equals(id)).findFirst().orElseThrow();
            assertThat(summary.version()).isEqualTo(version);
            assertThat(summary.icon()).isEqualTo(entry.getValue());
            assertThat(summary.isBuiltin()).isTrue();
            var definition=as(t.actor(),()->service().read(t.workspace(),id)).definition();
            assertThat(definition.get("projectType").asText()).isEqualTo("WEBSITE");
            sections+=definition.get("sections").size();
            for(var section:definition.get("sections")) {
                assertThat(section.get("items").size()).isGreaterThanOrEqualTo(2);
                for(var item:section.get("items")) {
                    items++;
                    assertThat(item.get("label").asText().toLowerCase(Locale.ROOT))
                        .doesNotContain("headline","button label","action label","empty-state","notification copy");
                    assertThat(item.get("instructions").asText()).isNotBlank();
                }
            }
        }
        assertThat(sections).isEqualTo(56);
        assertThat(items).isEqualTo(161);
    }
    @Test void specializedReleaseHasMeaningfulContentAcrossAllProjectTypes() {
        var t=tenant();
        var expected=Map.ofEntries(
            Map.entry("website.hotel-hospitality","bed-double"),
            Map.entry("website.fitness-wellness","dumbbell"),
            Map.entry("website.automotive","car"),
            Map.entry("website.accounting","calculator"),
            Map.entry("website.consulting","messages-square"),
            Map.entry("website.photography","camera"),
            Map.entry("website.event-services","calendar-days"),
            Map.entry("website.travel-agency","plane"),
            Map.entry("website.property-management","building-2"),
            Map.entry("website.pet-care","paw-print"),
            Map.entry("web_app.crm","contact-round"),
            Map.entry("web_app.marketplace","store"),
            Map.entry("web_app.booking","calendar-check"),
            Map.entry("web_app.learning","book-open"),
            Map.entry("web_app.inventory","boxes"),
            Map.entry("mobile_app.delivery","package-check"),
            Map.entry("mobile_app.fitness-tracker","activity"),
            Map.entry("mobile_app.community","users-round"),
            Map.entry("mobile_app.field-service","clipboard-list"),
            Map.entry("mobile_app.sports-media","trophy"));
        var current=as(t.actor(),()->service().list(t.workspace(),null,null)).data();
        var types=new HashMap<String,Integer>();
        int sections=0,items=0;
        for(var entry:expected.entrySet()) {
            UUID id=BuiltInTemplateSeeder.versionId(entry.getKey(),1);
            var summary=current.stream().filter(v->v.versionId().equals(id)).findFirst().orElseThrow();
            assertThat(summary.version()).isEqualTo(1);
            assertThat(summary.icon()).isEqualTo(entry.getValue());
            assertThat(summary.isBuiltin()).isTrue();
            var definition=as(t.actor(),()->service().read(t.workspace(),id)).definition();
            String type=definition.get("projectType").asText();
            assertThat(entry.getKey()).startsWith(type.toLowerCase(Locale.ROOT)+".");
            types.merge(type,1,Integer::sum);
            sections+=definition.get("sections").size();
            for(var section:definition.get("sections")) {
                assertThat(section.get("items").size()).isGreaterThanOrEqualTo(2);
                for(var item:section.get("items")) {
                    items++;
                    assertThat(item.get("label").asText().toLowerCase(Locale.ROOT))
                        .doesNotContain("headline","button label","action label","empty-state","notification copy");
                    assertThat(item.get("instructions").asText()).isNotBlank();
                }
            }
        }
        assertThat(types).containsExactlyInAnyOrderEntriesOf(Map.of("WEBSITE",10,"WEB_APP",5,"MOBILE_APP",5));
        assertThat(sections).isEqualTo(115);
        assertThat(items).isEqualTo(334);
    }
    @Test void everyCurrentTemplateHasUsefulQuestionsAndSupportedAttachmentRules() {
        var t=tenant();
        var current=as(t.actor(),()->service().list(t.workspace(),null,null)).data();
        int sections=0,items=0;
        var allowed=com.ayaantrix.collector.attachment.service.AttachmentValidationService.TYPES.keySet();
        for(var summary:current) {
            var definition=as(t.actor(),()->service().read(t.workspace(),summary.versionId())).definition();
            var labels=new HashSet<String>();
            for(var section:definition.get("sections")) {
                sections++;
                assertThat(section.get("items").size()).isGreaterThanOrEqualTo(2);
                for(var item:section.get("items")) {
                    items++;
                    String label=item.get("label").asText().strip().toLowerCase(Locale.ROOT);
                    assertThat(labels.add(label)).as("Duplicate question in %s: %s",summary.title(),label).isTrue();
                    assertThat(label).doesNotContain("headline","button label","action label","empty-state","notification copy");
                    assertThat(item.get("instructions").asText()).isNotBlank();
                    String type=item.get("type").asText();
                    if(type.equals("FILE")||type.equals("IMAGE")) {
                        var extensions=item.get("validation").path("allowedExtensions");
                        for(var extension:extensions) {
                            assertThat(allowed).contains(extension.asText());
                            if(type.equals("IMAGE")) assertThat(extension.asText()).isIn("jpg","jpeg","png");
                        }
                    }
                }
            }
        }
        assertThat(sections).isEqualTo(233);
        assertThat(items).isEqualTo(669);
    }
    @Test void attachmentCompatibilityRevisionsPreserveOriginalPublishedVersions() {
        var t=tenant();
        for(String key:List.of("website.ecommerce","website.construction")) {
            UUID original=BuiltInTemplateSeeder.versionId(key,1), revised=BuiltInTemplateSeeder.versionId(key,2);
            var old=as(t.actor(),()->service().read(t.workspace(),original)).definition();
            var current=as(t.actor(),()->service().read(t.workspace(),revised)).definition();
            assertThat(old.get("version").asInt()).isEqualTo(1);
            assertThat(current.get("version").asInt()).isEqualTo(2);
            assertThat(current.get("title")).isEqualTo(old.get("title"));
            var fields=new HashMap<String,tools.jackson.databind.JsonNode>();
            for(var section:current.get("sections")) for(var item:section.get("items")) fields.put(item.get("key").asText(),item);
            if(key.equals("website.ecommerce")) {
                assertThat(fields.get("catalog.import").get("validation").get("allowedExtensions").toString()).isEqualTo("[\"pdf\",\"txt\"]");
                assertThat(fields.get("catalog.import").get("instructions").asText()).contains("export it to PDF or plain text");
            } else {
                assertThat(fields.get("projects.photos").get("type").asText()).isEqualTo("IMAGE");
                assertThat(fields.get("projects.photos").get("validation").get("allowedExtensions").toString()).isEqualTo("[\"jpg\",\"jpeg\",\"png\"]");
                assertThat(fields.get("assets.documents").get("instructions").asText()).contains("drawings as PDF");
            }
        }
    }
    @Test void listUsesExactFrontendEnvelopeStableIdsAndNoEntityInternals() throws Exception {
        var t=tenant();var result=mvc.perform(get(t.root()+"/templates").header("Authorization",bearer(t)).header("X-Request-ID","template-catalog"))
            .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"))
            .andExpect(header().string("X-Request-ID","template-catalog")).andExpect(jsonPath("$.data.length()").value(40)).andReturn();
        var body=json.readTree(result.getResponse().getContentAsString());assertThat(body.propertyNames()).containsExactly("data");
        var latest=new HashMap<String,tools.jackson.databind.JsonNode>();
        for(var definition:seed().catalogDefinitions()) latest.put(definition.get("key").asText(),definition);
        var byId=new HashMap<UUID,tools.jackson.databind.JsonNode>();
        latest.forEach((key,definition)->byId.put(BuiltInTemplateSeeder.templateId(key),definition));
        var seen=new HashSet<UUID>();
        for(var summary:body.get("data")) {
            assertThat(summary.propertyNames()).containsExactlyInAnyOrder("id","title","projectType","industry","isBuiltin","version","versionId","icon");
            UUID id=UUID.fromString(summary.get("id").asText());
            assertThat(seen.add(id)).isTrue();
            var definition=byId.get(id);
            assertThat(definition).isNotNull();
            String key=definition.get("key").asText();
            int version=definition.get("version").asInt();
            assertThat(summary.get("icon").asText()).isNotBlank();
            assertThat(summary.get("isBuiltin").asBoolean()).isTrue();
            assertThat(summary.get("version").asInt()).isEqualTo(version);
            assertThat(summary.get("title").asText()).isEqualTo(definition.get("title").asText());
            assertThat(summary.get("projectType").asText()).isEqualTo(definition.get("projectType").asText());
            assertThat(summary.get("industry").asText()).isEqualTo(definition.get("industry").asText());
            assertThat(UUID.fromString(summary.get("versionId").asText())).isEqualTo(BuiltInTemplateSeeder.versionId(key,version));
        }
        assertThat(seen).containsExactlyInAnyOrderElementsOf(byId.keySet());
    }
    @ParameterizedTest @ValueSource(strings={"WEBSITE","WEB_APP","MOBILE_APP"})
    void filtersByExactProjectType(String type) throws Exception {
        var t=tenant();mvc.perform(get(t.root()+"/templates").param("projectType",type).header("Authorization",bearer(t)))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(type.equals("WEBSITE")?28:6))
            .andExpect(jsonPath("$.data[0].projectType").value(type));
    }
    @Test void filtersByIndustryAndCombinesFiltersWithoutFabricatedMatches() throws Exception {
        var t=tenant();mvc.perform(get(t.root()+"/templates").param("industry","PLUMBER").param("projectType","WEBSITE").header("Authorization",bearer(t)))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(1)).andExpect(jsonPath("$.data[0].versionId").value(BuiltInTemplateSeeder.versionId(KEY,2).toString()));
        mvc.perform(get(t.root()+"/templates").param("industry","PLUMBER").param("projectType","MOBILE_APP").header("Authorization",bearer(t)))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(0));
    }
    @Test void detailEnvelopeIsExactOriginalAndIndependentBetweenReads() throws Exception {
        var t=tenant();var result=mvc.perform(get(t.root()+"/template-versions/"+VERSION).header("Authorization",bearer(t)))
            .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store")).andReturn();
        var body=json.readTree(result.getResponse().getContentAsString());assertThat(body.propertyNames()).containsExactly("definition");
        assertThat(body.get("definition")).isEqualTo(seed().originals().get(0));
        var copy=as(t.actor(),()->service().read(t.workspace(),VERSION)).definition();((ObjectNode)copy.at("/sections/0/items/0")).put("label","consumer changed this");
        assertThat(as(t.actor(),()->service().read(t.workspace(),VERSION)).definition()).isEqualTo(seed().originals().get(0));
    }
    @Test void unknownVersionHasCorrelatedSafeProblem() throws Exception {
        var t=tenant();mvc.perform(get(t.root()+"/template-versions/"+UUID.randomUUID()).header("Authorization",bearer(t)).header("X-Request-ID","unknown-template"))
            .andExpect(status().isNotFound()).andExpect(content().contentTypeCompatibleWith("application/problem+json"))
            .andExpect(jsonPath("$.code").value("NOT_FOUND")).andExpect(jsonPath("$.traceId").value("unknown-template"))
            .andExpect(jsonPath("$.errors").isArray()).andExpect(header().string("X-Request-ID","unknown-template"));
    }
    @ParameterizedTest @ValueSource(strings={"/templates","/template-versions/"})
    void anonymousReadsRequireAgencyIdentity(String path) throws Exception {
        var t=tenant();mvc.perform(get(t.root()+path+(path.endsWith("/")?VERSION:"")))
            .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
    }
    @Test void foreignWorkspaceAndMissingWorkspaceBothReturn404() throws Exception {
        var owner=tenant();var stranger=actor();
        for(UUID id:List.of(owner.workspace(),UUID.randomUUID()))
            for(String suffix:List.of("/templates","/template-versions/"+VERSION))
                mvc.perform(get("/api/v1/workspaces/"+id+suffix).header("Authorization","Bearer "+stranger.access())).andExpect(status().isNotFound());
    }
    @Test void activeMemberCanReadButDisabledMemberImmediatelyLosesCatalog() throws Exception {
        var t=tenant();jdbc.update("update collector.subscriptions set plan_key='AGENCY',state='ACTIVE' where workspace_id=?",t.workspace());var member=actor();context.getBean(WorkspaceMemberRepository.class).saveAndFlush(new WorkspaceMember(t.workspace(),member.id(),WorkspaceRole.MEMBER,Instant.now()));
        mvc.perform(get(t.root()+"/templates").header("Authorization","Bearer "+member.access())).andExpect(status().isOk());
        jdbc.update("update collector.workspace_members set state='DISABLED' where workspace_id=? and user_id=?",t.workspace(),member.id());
        mvc.perform(get(t.root()+"/templates").header("Authorization","Bearer "+member.access())).andExpect(status().isNotFound());
        mvc.perform(get(t.root()+"/template-versions/"+VERSION).header("Authorization","Bearer "+member.access())).andExpect(status().isNotFound());
    }
    @Test void revokedSessionDeniesHttpAndDirectServiceReads() throws Exception {
        var t=tenant();context.getBean(AgencySessions.class).logoutAll(t.actor().jwt());
        mvc.perform(get(t.root()+"/templates").header("Authorization",bearer(t))).andExpect(status().isUnauthorized());
        assertThatThrownBy(()->as(t.actor(),()->service().read(t.workspace(),VERSION))).isInstanceOf(ApiException.class);
    }
    @Test void serviceItselfRequiresIdentityAndTenantAuthorization() {
        assertThatThrownBy(()->service().list(UUID.randomUUID(),null,null)).isInstanceOf(ApiException.class);
        var t=tenant();assertThatThrownBy(()->as(t.actor(),()->service().read(UUID.randomUUID(),VERSION))).isInstanceOf(ApiException.class);
        assertThat(Arrays.stream(TemplateCatalogRepository.class.getMethods()).map(java.lang.reflect.Method::getName)).doesNotContain("findAll","findById","save","deleteById");
    }
    @ParameterizedTest @ValueSource(strings={"/templates","/template-versions/"})
    void unsupportedMethodsStayDefaultDeniedEvenWithValidCsrf(String suffix) throws Exception {
        var t=tenant();String path=t.root()+suffix+(suffix.endsWith("/")?VERSION:"");
        for(String method:List.of("POST","PUT","PATCH","DELETE"))
            if (!(suffix.equals("/templates") && method.equals("POST")))
            mvc.perform(request(org.springframework.http.HttpMethod.valueOf(method),path).with(csrf().asHeader()).header("Authorization",bearer(t)).contentType("application/json").content("{}"))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
    }
    @Test void unsupportedDescendantsProjectRoutesAndCrossOriginRemainClosed() throws Exception {
        var t=tenant();for(String suffix:List.of("/templates/other","/templates/other/versions","/projects/closed/sections","/template-versions/"+VERSION+"/extra"))
            mvc.perform(get(t.root()+suffix).header("Authorization",bearer(t))).andExpect(status().isForbidden());
        mvc.perform(options(t.root()+"/templates").header("Origin","https://untrusted.example").header("Access-Control-Request-Method","GET"))
            .andExpect(status().isForbidden()).andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
    }
    @Test void invalidFiltersAndIdentifiersHaveSafe400Problems() throws Exception {
        var t=tenant();for(String query:List.of("?projectType=NATIVE","?industry="+"x".repeat(81)))
            mvc.perform(get(t.root()+"/templates"+query).header("Authorization",bearer(t))).andExpect(status().isBadRequest())
                .andExpect(content().contentTypeCompatibleWith("application/problem+json"));
        mvc.perform(get(t.root()+"/templates").param("industry"," ").header("Authorization",bearer(t))).andExpect(status().isBadRequest());
        mvc.perform(get(t.root()+"/template-versions/not-a-uuid").header("Authorization",bearer(t))).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("MALFORMED_REQUEST"));
    }
    @Test void readOnlyWorkspaceCanStillReadExistingCatalog() throws Exception {
        var t=tenant();jdbc.update("update collector.workspaces set state='READ_ONLY' where id=?",t.workspace());
        mvc.perform(get(t.root()+"/templates").header("Authorization",bearer(t))).andExpect(status().isOk());
    }
    void custom(Tenant t,UUID id,UUID version) {
        paid(t);
        var d=seed().originals().get(0);
        jdbc.update("insert into collector.templates(id,workspace_id,template_key,project_type,industry,title,is_builtin,version) values (?,?,?,'WEBSITE','PLUMBER','Custom',false,1)",id,t.workspace(),"custom."+id);
        jdbc.update("insert into collector.template_versions(id,template_id,version_no,schema_version,definition) values (?,?,1,1,?::jsonb)",version,id,d.toString());
    }
    void paid(Tenant t) {
        jdbc.update("update collector.subscriptions set plan_key='SOLO',state='ACTIVE',current_period_start='2026-11-01T00:00:00Z',current_period_end='2026-12-01T00:00:00Z' where workspace_id=?",t.workspace());
    }
    @Test void freeTemplateWritesDeniedAndPaidVersionsRemainImmutable() throws Exception {
        var t=tenant();var definition=seed().originals().get(0);
        String body=json.writeValueAsString(Map.of("definition",definition));
        mvc.perform(post(t.root()+"/templates").with(csrf().asHeader()).header("Authorization",bearer(t)).contentType("application/json").content(body))
            .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("PLAN_FEATURE_UNAVAILABLE"));
        paid(t);
        mvc.perform(post(t.root()+"/templates").header("Authorization",bearer(t)).contentType("application/json").content(body)).andExpect(status().isForbidden());
        var created=mvc.perform(post(t.root()+"/templates").with(csrf().asHeader()).header("Authorization",bearer(t)).contentType("application/json").content(body))
            .andExpect(status().isCreated()).andReturn();
        var result=json.readTree(created.getResponse().getContentAsString());String root=t.root()+"/templates/"+result.path("id").asText();
        UUID original=UUID.fromString(result.path("versionId").asText());
        var edited=(ObjectNode)definition.deepCopy();edited.put("title","Updated private template");
        String save=json.writeValueAsString(Map.of("definition",edited,"expectedVersion",1));
        mvc.perform(put(root+"/draft").with(csrf().asHeader()).header("Authorization",bearer(t)).contentType("application/json").content(save))
            .andExpect(status().isOk()).andExpect(jsonPath("$.version").value(2));
        mvc.perform(put(root+"/draft").with(csrf().asHeader()).header("Authorization",bearer(t)).contentType("application/json").content(save))
            .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("VERSION_CONFLICT"));
        mvc.perform(post(root+"/versions").with(csrf().asHeader()).header("Authorization",bearer(t)).contentType("application/json").content("{\"expectedVersion\":2}"))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.version").value(3));
        assertThat(as(t.actor(),()->service().read(t.workspace(),original)).definition()).isEqualTo(definition);
        var stranger=tenant();mvc.perform(get(root+"/draft").header("Authorization",bearer(stranger))).andExpect(status().isNotFound());
    }
    @Test void scopedRepositoryDoesNotLeakAnotherWorkspaceDefinitionOrCatalogEntry() throws Exception {
        var a=tenant();var b=tenant();UUID id=UUID.randomUUID(),version=UUID.randomUUID();custom(a,id,version);
        mvc.perform(get(a.root()+"/templates").header("Authorization",bearer(a))).andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(41));
        mvc.perform(get(b.root()+"/templates").header("Authorization",bearer(b))).andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(40));
        mvc.perform(get(b.root()+"/template-versions/"+version).header("Authorization",bearer(b))).andExpect(status().isNotFound());
        mvc.perform(get(a.root()+"/template-versions/"+version).header("Authorization",bearer(a))).andExpect(status().isOk());
    }
    @Test void concurrentSeedRunsAreIdempotentAndPreserveUserCreatedCatalog() throws Exception {
        var t=tenant();UUID id=UUID.randomUUID(),version=UUID.randomUUID();custom(t,id,version);
        String before=jdbc.queryForObject("select row_to_json(v)::text from collector.template_versions v where id=?",String.class,version);
        var start=new CountDownLatch(1);
        try(var pool=Executors.newFixedThreadPool(4)){
            var jobs=new ArrayList<Future<?>>();for(int i=0;i<4;i++)jobs.add(pool.submit(()->{start.await();seed().seed();return null;}));
            start.countDown();for(var job:jobs)job.get(20,TimeUnit.SECONDS);
        }
        assertThat(count("templates")).isEqualTo(40);assertThat(count("template_versions")).isEqualTo(52);
        assertThat(jdbc.queryForObject("select row_to_json(v)::text from collector.template_versions v where id=?",String.class,version)).isEqualTo(before);
    }
    @Test void databaseRejectsDuplicateIdentityVersionUnsupportedTypeAndMutablePublishedContent() {
        UUID id=BuiltInTemplateSeeder.templateId(KEY);
        assertThatThrownBy(()->jdbc.update("insert into collector.templates(template_key,project_type,title,is_builtin) values (?,'WEBSITE','Duplicate',true)",KEY)).isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        assertThatThrownBy(()->jdbc.update("insert into collector.template_versions(template_id,version_no,schema_version,definition) values (?,1,1,'{}')",id)).isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        assertThatThrownBy(()->jdbc.update("insert into collector.templates(template_key,project_type,title,is_builtin) values ('invalid','NATIVE','Invalid',true)")).isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        assertThatThrownBy(()->jdbc.update("update collector.template_versions set definition='{}' where id=?",VERSION)).isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        assertThatThrownBy(()->jdbc.update("delete from collector.template_versions where id=?",VERSION)).isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    }
    @Test void seedDetectsPublishedConflictAndRollsBackWholeBatchWithoutOverwriting() {
        // Corruption is test-only, inside a rollback transaction with the immutable trigger temporarily disabled.
        tx().executeWithoutResult(status->{
            status.setRollbackOnly();jdbc.execute("alter table collector.template_versions disable trigger template_versions_immutable");
            var last=BuiltInTemplateSeeder.versionId("mobile_app.starter",1);
            jdbc.update("update collector.template_versions set definition=jsonb_set(definition,'{title}','\"Conflicting published title\"') where id=?",last);
            assertThatThrownBy(()->seed().seed()).isInstanceOf(IllegalStateException.class).hasMessageNotContaining("Conflicting published title");
            assertThat(jdbc.queryForObject("select definition->>'title' from collector.template_versions where id=?",String.class,last)).isEqualTo("Conflicting published title");
        });
        seed().seed();assertThat(count("template_versions")).isEqualTo(52);
    }
    @Test void failedStartupRollsBackNewSeedsAndPreservesConflictingPublishedDefinition() throws Exception {
        jdbc.execute("create database template_seed_conflict");String url="jdbc:postgresql://"+POSTGRES.getHost()+":"+POSTGRES.getMappedPort(5432)+"/template_seed_conflict";
        var source=new DriverManagerDataSource(url,POSTGRES.getUsername(),POSTGRES.getPassword());var data=new JdbcTemplate(source);
        Flyway.configure().dataSource(source).load().migrate();
        String key="mobile_app.starter";UUID id=BuiltInTemplateSeeder.templateId(key),version=BuiltInTemplateSeeder.versionId(key,1);
        var original=seed().originals().get(9);var conflict=(ObjectNode)original.deepCopy();conflict.put("title","Previously published title");
        data.update("insert into collector.templates(id,template_key,project_type,industry,title,is_builtin,version) values (?,?,'MOBILE_APP','GENERAL',?,true,1)",id,key,original.get("title").asText());
        data.update("insert into collector.template_versions(id,template_id,version_no,schema_version,definition) values (?,?,1,1,?::jsonb)",version,id,conflict.toString());
        assertThatThrownBy(()->start(url)).isInstanceOf(IllegalStateException.class).hasStackTraceContaining("No seed data was overwritten");
        assertThat(data.queryForObject("select count(*) from collector.templates",Integer.class)).isEqualTo(1);
        assertThat(data.queryForObject("select count(*) from collector.template_versions",Integer.class)).isEqualTo(1);
        assertThat(json.readTree(data.queryForObject("select definition::text from collector.template_versions where id=?",String.class,version))).isEqualTo(conflict);
    }
    @Test void seedingPreservesLaterPublishedVersionsAndHistoricReadsStayStable() {
        var t=tenant();
        tx().executeWithoutResult(status->{
            status.setRollbackOnly();var next=(ObjectNode)seed().originals().get(0).deepCopy();next.put("version",3).put("title","Next published version");
            UUID version=BuiltInTemplateSeeder.versionId(KEY,3);
            jdbc.update("insert into collector.template_versions(id,template_id,version_no,schema_version,definition) values (?,?,3,1,?::jsonb)",version,BuiltInTemplateSeeder.templateId(KEY),next.toString());
            seed().seed();
            assertThat(as(t.actor(),()->service().list(t.workspace(),null,"PLUMBER")).data()).singleElement().satisfies(summary->{
                assertThat(summary.version()).isEqualTo(3);assertThat(summary.versionId()).isEqualTo(version);
            });
            assertThat(as(t.actor(),()->service().read(t.workspace(),VERSION)).definition()).isEqualTo(seed().originals().get(0));
            assertThat(as(t.actor(),()->service().read(t.workspace(),version)).definition()).isEqualTo(next);
        });
    }
    @Test void restartingPreservesExactSeedsIdsTimestampsAndLiveWorkspaceSession() throws Exception {
        var t=tenant();String before=jdbc.queryForObject("select jsonb_agg(to_jsonb(v) order by id)::text from collector.template_versions v",String.class);
        context.close();open();
        assertThat(jdbc.queryForObject("select jsonb_agg(to_jsonb(v) order by id)::text from collector.template_versions v",String.class)).isEqualTo(before);
        mvc.perform(get(t.root()+"/template-versions/"+VERSION).header("Authorization",bearer(t))).andExpect(status().isOk());
        assertThat(count("templates")).isEqualTo(40);
    }
    @Test void v27PreservesPopulatedLegacyTrialAndPaidSubscriptions() {
        jdbc.execute("create database pricing_v27_upgrade");
        String url="jdbc:postgresql://"+POSTGRES.getHost()+":"+POSTGRES.getMappedPort(5432)+"/pricing_v27_upgrade";
        var source=new DriverManagerDataSource(url,POSTGRES.getUsername(),POSTGRES.getPassword());
        var data=new JdbcTemplate(source);
        Flyway.configure().dataSource(source).target("26").load().migrate();
        for (String state:List.of("TRIALING","ACTIVE","PAST_DUE","READ_ONLY","SUSPENDED")) {
            UUID workspace=UUID.randomUUID();
            data.update("insert into collector.workspaces(id,name,timezone) values (?,?,'UTC')",workspace,"Preserved "+state);
            data.update("insert into collector.subscriptions(workspace_id,plan_key,state,current_period_start,current_period_end) values (?,'AGENCY',?,now()-interval '30 days',now()-interval '1 day')",workspace,state);
        }
        String before=data.queryForObject("select jsonb_agg(to_jsonb(s) order by id)::text from collector.subscriptions s",String.class);
        String workspacesBefore=data.queryForObject("select jsonb_agg(to_jsonb(w) order by id)::text from collector.workspaces w",String.class);
        var flyway=Flyway.configure().dataSource(source).load();
        flyway.migrate();
        assertThat(flyway.validateWithResult().validationSuccessful).isTrue();
        assertThat(data.queryForObject("select jsonb_agg(to_jsonb(s) order by id)::text from collector.subscriptions s",String.class)).isEqualTo(before);
        assertThat(data.queryForObject("select jsonb_agg(to_jsonb(w) order by id)::text from collector.workspaces w",String.class)).isEqualTo(workspacesBefore);
        assertThat(flyway.migrate().migrationsExecuted).isZero();
    }
    @Test void v6UpgradePreservesExistingIdentityWorkspaceAndMembershipAcrossStartup() throws Exception {
        jdbc.execute("create database template_v6_upgrade");String url="jdbc:postgresql://"+POSTGRES.getHost()+":"+POSTGRES.getMappedPort(5432)+"/template_v6_upgrade";
        var source=new DriverManagerDataSource(url,POSTGRES.getUsername(),POSTGRES.getPassword());var data=new JdbcTemplate(source);
        Flyway.configure().dataSource(source).target("6").load().migrate();UUID user=UUID.randomUUID(),workspace=UUID.randomUUID();
        data.update("insert into collector.users(id,email_normalized,display_name,password_hash) values (?,'upgrade@example.test','Synthetic',?)",user,hash);
        data.update("insert into collector.workspaces(id,name,timezone) values (?,'Preserved workspace','UTC')",workspace);
        data.update("insert into collector.workspace_members(workspace_id,user_id,role) values (?,?,'OWNER')",workspace,user);
        try(var upgraded=start(url)){
            assertThat(upgraded.getBean(Flyway.class).info().applied()).hasSize(35);
            assertThat(upgraded.getBean(Flyway.class).validateWithResult().validationSuccessful).isTrue();
            assertThat(data.queryForObject("select name from collector.workspaces where id=?",String.class,workspace)).isEqualTo("Preserved workspace");
            assertThat(data.queryForObject("select count(*) from collector.workspace_members where workspace_id=? and user_id=?",Integer.class,workspace,user)).isEqualTo(1);
            assertThat(data.queryForObject("select password_hash from collector.users where id=?",String.class,user)).isEqualTo(hash);
            assertThat(data.queryForObject("select count(*) from collector.templates",Integer.class)).isEqualTo(40);
        }
    }
}
