package com.ayaantrix.collector.branding;

import com.ayaantrix.collector.auth.entity.TokenPurpose;
import com.ayaantrix.collector.auth.repository.AccountTokenRepository;
import com.ayaantrix.collector.auth.security.SecureAccountTokens;
import com.ayaantrix.collector.auth.service.AccountRequestLimiter;
import com.ayaantrix.collector.clientaccess.repository.ClientAccessRepository;
import com.ayaantrix.collector.workspace.service.WorkspaceTeamPolicy;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.time.Clock;
import java.util.Base64;

@RestController
@RequestMapping("/api/v1/branding/invitation")
public class InvitationBrandingController {
    private final AccountTokenRepository tokens;
    private final SecureAccountTokens secrets;
    private final AccountRequestLimiter limiter;
    private final WorkspaceTeamPolicy team;
    private final ClientAccessRepository clients;
    private final JdbcTemplate jdbc;
    private final Clock clock;

    public InvitationBrandingController(AccountTokenRepository tokens, SecureAccountTokens secrets,
            AccountRequestLimiter limiter, WorkspaceTeamPolicy team, ClientAccessRepository clients,
            JdbcTemplate jdbc, Clock clock) {
        this.tokens = tokens; this.secrets = secrets; this.limiter = limiter;
        this.team = team; this.clients = clients; this.jdbc = jdbc; this.clock = clock;
    }

    public record Request(String token, TokenPurpose purpose) {
        @Override public String toString() { return "InvitationBranding[redacted]"; }
    }

    // Possession of a currently usable invitation is required; no lookup by project or workspace ID.
    // This endpoint never consumes the invitation or grants access.
    @PostMapping
    public ResponseEntity<BrandImageService.Image> preview(@RequestBody Request body, HttpServletRequest request) {
        limiter.check("INVITATION_BRANDING", request.getRemoteAddr(), 30);
        String image = null;
        if (body != null && (body.purpose() == TokenPurpose.CLIENT_INVITE || body.purpose() == TokenPurpose.TEAM_INVITE)) {
            try {
                var token = tokens.findByTokenHashAndPurpose(secrets.digest(body.token()), body.purpose())
                        .filter(t -> t.isUsableFor(body.purpose(), clock.instant()));
                if (token.isPresent()) {
                    var t = token.get();
                    boolean eligible = body.purpose() == TokenPurpose.TEAM_INVITE ? team.canDeliver(t)
                            : clients.canDeliver(t.getWorkspaceId(), t.getProjectId(), t.getContactId(), clock.instant());
                    if (eligible) image = jdbc.query("select png from collector.workspace_brand_images where workspace_id=?",
                        (rs, n) -> Base64.getEncoder().encodeToString(rs.getBytes(1)),
                        t.getWorkspaceId()).stream().findFirst().orElse(null);
                }
            } catch (IllegalArgumentException ignored) {
                // Same generic response for malformed, expired, revoked and absent invitations.
            }
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .header("Referrer-Policy", "no-referrer").body(new BrandImageService.Image(image));
    }
}
