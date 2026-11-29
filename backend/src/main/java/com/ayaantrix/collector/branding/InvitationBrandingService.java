package com.ayaantrix.collector.branding;

import com.ayaantrix.collector.auth.entity.TokenPurpose;
import com.ayaantrix.collector.auth.repository.AccountTokenRepository;
import com.ayaantrix.collector.auth.security.SecureAccountTokens;
import com.ayaantrix.collector.clientaccess.repository.ClientAccessRepository;
import com.ayaantrix.collector.workspace.repository.WorkspaceSubscriptionRepository;
import com.ayaantrix.collector.workspace.service.WorkspaceTeamPolicy;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.Clock;
import java.util.Base64;

@Service
@Transactional
public class InvitationBrandingService {
    private final AccountTokenRepository tokens;
    private final SecureAccountTokens secrets;
    private final ClientAccessRepository clients;
    private final WorkspaceTeamPolicy team;
    private final JdbcTemplate jdbc;
    private final Clock clock;
    private final WorkspaceSubscriptionRepository plans;

    public InvitationBrandingService(AccountTokenRepository tokens, SecureAccountTokens secrets,
            ClientAccessRepository clients, WorkspaceTeamPolicy team, JdbcTemplate jdbc, Clock clock, WorkspaceSubscriptionRepository plans) {
        this.tokens = tokens;
        this.secrets = secrets;
        this.clients = clients;
        this.team = team;
        this.jdbc = jdbc;
        this.clock = clock;
        this.plans = plans;
    }

    // Only a live, unconsumed invitation is a capability to view its workspace logo.
    // No workspace or project ID supplied by a caller can grant access.
    public BrandImageService.Image preview(String raw, boolean teamInvitation) {
        var empty = new BrandImageService.Image(null);
        try {
            var purpose = teamInvitation ? TokenPurpose.TEAM_INVITE : TokenPurpose.CLIENT_INVITE;
            var token = tokens.findByTokenHashAndPurpose(secrets.digest(raw), purpose)
                    .filter(t -> t.isUsableFor(purpose, clock.instant())).orElse(null);
            if (token == null) return empty;
            if (teamInvitation) {
                if (!team.canDeliver(token)) return empty;
            } else {
                if (!clients.canDeliver(token.getWorkspaceId(), token.getProjectId(), token.getContactId(), clock.instant())
                        || plans.findByWorkspaceId(token.getWorkspaceId()).filter(plan -> plan.readable(clock.instant())).isEmpty()
                        || clients.contact(token.getWorkspaceId(), token.getProjectId(), token.getContactId())
                                .filter(grant -> token.getEmailNormalized().equals(grant.email())).isEmpty()) return empty;
            }
            return jdbc.query("select png from collector.workspace_brand_images where workspace_id=?",
                    (rs, row) -> new BrandImageService.Image(Base64.getEncoder().encodeToString(rs.getBytes(1))),
                    token.getWorkspaceId()).stream().findFirst().orElse(empty);
        } catch (IllegalArgumentException ignored) {
            return empty;
        }
    }
}
