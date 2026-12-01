package com.ayaantrix.collector.reminder.service;

import com.ayaantrix.collector.clientaccess.security.ClientAccessAuthorization;
import com.ayaantrix.collector.common.error.ApiException;
import com.ayaantrix.collector.common.repository.*;
import com.ayaantrix.collector.project.entity.Project;
import com.ayaantrix.collector.project.repository.*;
import com.ayaantrix.collector.project.security.ProjectAuthorization;
import com.ayaantrix.collector.reminder.dto.ReminderDtos.*;
import com.ayaantrix.collector.reminder.repository.ReminderRepository;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.*;
import java.time.temporal.TemporalAdjusters;
import java.util.*;

@Service
@Transactional
public class ReminderService {
    private static final UUID NONE = new UUID(0, 0);
    private final ProjectAuthorization agency;
    private final ProjectRepository projects;
    private final ProjectStructureRepository structure;
    private final ClientAccessAuthorization clients;
    private final ReminderRepository repo;
    private final AuditRepository audit;
    private final IdempotencyRepository requests;
    private final Clock clock;
    private final com.ayaantrix.collector.sms.service.SmsService sms;

    public ReminderService(
            ProjectAuthorization agency,
            ProjectRepository projects,
            ProjectStructureRepository structure,
            ClientAccessAuthorization clients,
            ReminderRepository repo,
            AuditRepository audit,
            IdempotencyRepository requests,
            Clock clock,
            com.ayaantrix.collector.sms.service.SmsService sms) {
        this.sms = sms;
        this.agency = agency;
        this.projects = projects;
        this.structure = structure;
        this.clients = clients;
        this.repo = repo;
        this.audit = audit;
        this.requests = requests;
        this.clock = clock;
    }

    private Project owner(UUID w, UUID p, boolean write) {
        var a = agency.access(w, true);
        if (write) agency.writable(a);
        var project=projects.lockForStructure(w, p).orElseThrow(ProjectAuthorization::missing);
        if(project.state()==com.ayaantrix.collector.project.entity.ProjectState.DELETION_PENDING)throw ProjectAuthorization.missing();
        return project;
    }

    public Policy policy(UUID w, UUID p) {
        return policy(owner(w, p, false));
    }

    public Policy policy(Project p) {
        var stored = repo.ensure(p.workspaceId(), p.id(), p.timezone(), p.dueDate(), clock.instant());
        return new Policy(stored.version(), stored.enabled(), stored.paused(), stored.timezone(),
                stored.rules().stream().filter(rule -> "EMAIL".equals(rule.channel())).toList());
    }

    public Policy update(UUID w, UUID p, Update input) {
        var project = owner(w, p, true);
        var previous = policy(project);
        var tier=agency.entitlements().admissionPlan(w).reminders();
        agency.entitlements().require(tier!=com.ayaantrix.collector.workspace.entity.PlanKey.ReminderTier.NONE,"automatic reminders");
        if(tier==com.ayaantrix.collector.workspace.entity.PlanKey.ReminderTier.BASIC
                && !input.paused() && !Boolean.FALSE.equals(input.enabled()))
            agency.entitlements().require(basicRules(input.rules()) && input.timezone().equals(project.timezone()),"advanced reminder scheduling");
        zone(input.timezone());
        var ids = new HashSet<UUID>();
        for (var r : input.rules()) {
            if (!"EMAIL".equals(r.channel()) || !ids.add(r.id())) throw invalid();
            try {
                LocalTime.parse(r.localTime());
            } catch (DateTimeException e) {
                throw invalid();
            }
        }
        if (previous.version() != input.expectedVersion())
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "REMINDER_POLICY_CONFLICT",
                    "Reload the reminder policy before saving.");
        repo.update(
                w,
                p,
                input,
                input.enabled() == null ? previous.enabled() : input.enabled(),
                clock.instant());
        audit.write(
                w,
                p,
                agency.access(w, true).member().userId(),
                "REMINDER_POLICY_UPDATED",
                "PROJECT",
                p,
                Map.of("version", previous.version() + 1),
                clock.instant());
        return policy(project);
    }

    public Preview preview(UUID w, UUID p, Send input) {
        var project = owner(w, p, false);
        if (!"EMAIL".equals(input.channel())) throw invalid();
        var policy = policy(project);
        var c = repo.contact(w, p, input.contactId()).orElseThrow(ProjectAuthorization::missing);
        var reasons = reasons(project, policy, c, input.channel(), NONE);
        long missing = missing(w, p);
        return new Preview(
                input.channel(),
                input.channel().equals("SMS")
                        ? null
                        : "Your content for " + project.title() + " is still needed",
                input.channel().equals("SMS")
                        ? sms.previewBody(project.title(), missing)
                        : "Please complete "
                                + missing
                                + " required content items for "
                                + project.title()
                                + ". A fresh secure project link and reminder preferences link will"
                                + " be included when sent.",
                reasons.isEmpty(),
                reasons,
                input.channel().equals("SMS")
                        ? com.ayaantrix.collector.sms.service.SmsRules.segments(
                                sms.previewBody(project.title(), missing))
                        : null);
    }

    public UUID send(UUID w, UUID p, Send input, String key) {
        var project = owner(w, p, true);
        if (!"EMAIL".equals(input.channel())) throw invalid();
        var actor = agency.access(w, true).member().userId();
        var now = clock.instant();
        String route = "reminder-send:" + p, hash = IdempotencyRepository.hash(input.toString());
        var replay = requests.replay(w, actor, route, key, hash, now);
        if (replay.isPresent()) return UUID.fromString(replay.get().replace("\"", ""));
        var pol = policy(project);
        var c = repo.contact(w, p, input.contactId()).orElseThrow(ProjectAuthorization::missing);
        var reasons = reasons(project, pol, c, input.channel(), NONE);
        if (!reasons.isEmpty())
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "REMINDER_INELIGIBLE",
                    "Reminder unavailable: " + String.join(", ", reasons));
        var zone = zone(c.timezone() == null ? pol.timezone() : c.timezone());
        var day = now.atZone(zone).toLocalDate();
        var id =
                repo.enqueue(
                        input.channel(),
                        w,
                        p,
                        c.id(),
                        pol.version(),
                        UUID.randomUUID(),
                        true,
                        day,
                        day,
                        zone.getId(),
                        recipient(w, p, c, input.channel()),
                        now,
                        now);
        requests.remember(w, actor, route, key, hash, "\"" + id + "\"", 202, now);
        audit.write(
                w, p, actor, "REMINDER_QUEUED", "DELIVERY", id, Map.of("channel", "EMAIL"), now);
        return id;
    }

    public List<String> reasons(
            Project project,
            Policy policy,
            ReminderRepository.Contact c,
            String channel,
            UUID except) {
        var r = new ArrayList<String>();
        UUID w = project.workspaceId(), p = project.id();
        var plan=agency.entitlements().current(w);
        if(plan.reminders()==com.ayaantrix.collector.workspace.entity.PlanKey.ReminderTier.NONE
                || (plan.reminders()==com.ayaantrix.collector.workspace.entity.PlanKey.ReminderTier.BASIC && !basicRules(policy.rules())))
            r.add("PLAN_FEATURE_UNAVAILABLE");
        if (!"EMAIL".equals(channel)) return List.of("CHANNEL_UNAVAILABLE");
        if (!"ACTIVE".equals(project.state().name())) r.add("PROJECT_NOT_ACTIVE");
        if (!policy.enabled() || policy.paused()) r.add("POLICY_PAUSED");
        if (clients.available(w, p, c.id(), true).isEmpty()) r.add("GRANT_UNAVAILABLE");
        if (channel.equals("EMAIL") && !c.emailEnabled()) r.add("EMAIL_DISABLED");
        if (channel.equals("EMAIL") && c.suppression() != null) r.add("EMAIL_SUPPRESSED");
        if (missing(w, p) == 0) r.add("NO_CLIENT_ACTION");
        var now = clock.instant();
        var zone = zone(c.timezone() == null ? policy.timezone() : c.timezone());
        if (!repo.dayAvailable(
                w, recipient(w, p, c, channel), now.atZone(zone).toLocalDate(), except, now))
            r.add("DAILY_LIMIT");
        var monday =
                now.atZone(zone(policy.timezone()))
                        .toLocalDate()
                        .with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        if (!repo.weekAvailable(
                w,
                p,
                monday.atStartOfDay(zone(policy.timezone())).toInstant(),
                monday.plusWeeks(1).atStartOfDay(zone(policy.timezone())).toInstant(),
                except)) r.add("WEEKLY_LIMIT");
        return r;
    }

    private boolean basicRules(List<Rule> rules){
        return rules.size()==3 && rules.stream().map(Rule::daysRelativeToDueDate).collect(java.util.stream.Collectors.toSet()).equals(Set.of(-3,0,3))
            && rules.stream().allMatch(r->r.channel().equals("EMAIL")&&r.localTime().equals("10:00")&&r.weekdaysOnly());
    }

    public long missing(UUID w, UUID p) {
        return structure.progress(w, List.of(p)).get(p).clientActionRequired();
    }

    public static String recipient(ReminderRepository.Contact c) {
        return IdempotencyRepository.hash(c.email().toLowerCase(Locale.ROOT));
    }

    public String recipient(UUID w, UUID p, ReminderRepository.Contact c, String channel) {
        return channel.equals("SMS") ? sms.numberKey(w, p, c.id()) : recipient(c);
    }

    public Map<String, Object> history(UUID w, UUID p, int page, int size) {
        owner(w, p, false);
        if (page < 0 || size < 1 || size > 100 || page > 100000) throw invalid();
        var data = repo.history(w, p, page, size);
        return Map.of(
                "data",
                data,
                "page",
                Map.of("page", page, "size", size, "totalElements", repo.historyCount(w, p)));
    }

    public Preferences preferences(String cookie, UUID p) {
        var a = clients.notificationSession(cookie, p);
        return prefs(
                a.grant().workspace(),
                p,
                a.grant().contact(),
                repo.contact(a.grant().workspace(), p, a.grant().contact())
                        .orElseThrow(ProjectAuthorization::missing));
    }

    public Preferences preferences(String cookie, UUID p, ChangePreferences input) {
        var a = clients.notificationSession(cookie, p);
        if (input.timezone() != null) zone(input.timezone());
        repo.preferences(a.grant().workspace(), p, a.grant().contact(), input, clock.instant());
        sms.timezoneChanged(a.grant().workspace(), p, a.grant().contact(), input.timezone());
        audit.writeClient(
                a.grant().workspace(),
                p,
                a.grant().contact(),
                "REMINDER_PREFERENCES_UPDATED",
                a.grant().contact(),
                clock.instant());
        return prefs(
                a.grant().workspace(),
                p,
                a.grant().contact(),
                repo.contact(a.grant().workspace(), p, a.grant().contact())
                        .orElseThrow(ProjectAuthorization::missing));
    }

    private Preferences prefs(UUID w, UUID p, UUID contact, ReminderRepository.Contact c) {
        return new Preferences(
                c.emailEnabled(),
                c.timezone(),
                sms.status(w, p, contact),
                c.suppression(),
                sms.available(),
                com.ayaantrix.collector.sms.service.SmsService.CONSENT_VERSION,
                sms.usage(w));
    }

    public static ZoneId zone(String zone) {
        try {
            return ZoneId.of(zone);
        } catch (Exception e) {
            throw invalid();
        }
    }

    private static ApiException invalid() {
        return new ApiException(
                HttpStatus.BAD_REQUEST,
                "VALIDATION_FAILED",
                "Reminder settings are invalid; only email rules are supported.");
    }
}
