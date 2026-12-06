package com.ayaantrix.collector.common.security;

import com.ayaantrix.collector.auth.service.AccountRequestLimiter;
import com.ayaantrix.collector.common.error.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.util.Locale;
import java.util.UUID;

/** Operational throttles, not commercial quotas. Durable counters are shared by API/worker replicas. */
@Component
public class WorkspaceAbusePolicy {
    private final AccountRequestLimiter limits;
    private final int contactsPerMinute, invitationsPerMinute, recipientPerMinute, emailsPerDay;

    public WorkspaceAbusePolicy(AccountRequestLimiter limits,
            @Value("${collector.abuse.contacts-per-minute:120}") int contactsPerMinute,
            @Value("${collector.abuse.invitations-per-minute:60}") int invitationsPerMinute,
            @Value("${collector.abuse.invitations-per-recipient-minute:10}") int recipientPerMinute,
            @Value("${collector.abuse.workspace-emails-per-day:300}") int emailsPerDay) {
        if (contactsPerMinute < 1 || invitationsPerMinute < 1 || recipientPerMinute < 1
                || emailsPerDay < 1 || emailsPerDay >= 1000000 || contactsPerMinute >= 1000000
                || invitationsPerMinute >= 1000000 || recipientPerMinute >= 1000000)
            throw new IllegalStateException("Invalid workspace abuse protection configuration.");
        this.limits = limits;
        this.contactsPerMinute = contactsPerMinute;
        this.invitationsPerMinute = invitationsPerMinute;
        this.recipientPerMinute = recipientPerMinute;
        this.emailsPerDay = emailsPerDay;
    }

    public void contactCreation(UUID workspace) {
        limits.checkWorkspace("CONTACT_CREATE_WS", workspace.toString(), contactsPerMinute);
    }

    /** Call only after live authorization and idempotency replay checks, before replacing a link. */
    public void invitation(UUID workspace, String email) {
        limits.checkWorkspace("INVITE_WS", workspace.toString(), invitationsPerMinute);
        limits.checkWorkspace("INVITE_RECIPIENT_WS", workspace + ":" + email.strip().toLowerCase(Locale.ROOT),
                recipientPerMinute);
        emailBudget(workspace);
    }

    public void reminder(UUID workspace) {
        emailBudget(workspace);
    }

    private void emailBudget(UUID workspace) {
        try {
            limits.checkWorkspaceDaily("WORKSPACE_EMAIL_DAY", workspace.toString(), emailsPerDay);
        } catch (ApiException denied) {
            if (!"RATE_LIMITED".equals(denied.getCode())) throw denied;
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "EMAIL_BUDGET_REACHED",
                    "The workspace daily email safety budget has been reached. Retry after the UTC day resets.");
        }
    }
}
