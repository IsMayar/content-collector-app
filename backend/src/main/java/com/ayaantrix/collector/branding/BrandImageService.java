package com.ayaantrix.collector.branding;

import com.ayaantrix.collector.clientaccess.security.ClientAccessAuthorization;
import com.ayaantrix.collector.common.error.ApiException;
import com.ayaantrix.collector.workspace.entity.Workspace;
import com.ayaantrix.collector.workspace.entity.WorkspaceMember;
import com.ayaantrix.collector.workspace.repository.WorkspaceMemberRepository;
import com.ayaantrix.collector.workspace.repository.WorkspaceSubscriptionRepository;
import com.ayaantrix.collector.workspace.security.WorkspaceAuthorization;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.Clock;
import java.util.Base64;
import java.util.UUID;

@Service
@Transactional
public class BrandImageService {
    public record Image(String image) {}

    private final JdbcTemplate jdbc;
    private final WorkspaceAuthorization auth;
    private final WorkspaceMemberRepository members;
    private final WorkspaceSubscriptionRepository plans;
    private final ClientAccessAuthorization clients;
    private final Clock clock;

    public BrandImageService(JdbcTemplate jdbc, WorkspaceAuthorization auth,
            WorkspaceMemberRepository members, WorkspaceSubscriptionRepository plans,
            ClientAccessAuthorization clients, Clock clock) {
        this.jdbc = jdbc;
        this.auth = auth;
        this.members = members;
        this.plans = plans;
        this.clients = clients;
        this.clock = clock;
    }

    public UUID authorizePhoto() {
        return auth.actor();
    }

    public void authorizeLogo(UUID workspace) {
        var w = auth.require(workspace, auth.actor(), true).workspace();
        if (w.state() != Workspace.State.ACTIVE ||
                plans.lockedForWorkspace(workspace).filter(p -> p.writable(clock.instant())).isEmpty())
            throw new ApiException(HttpStatus.FORBIDDEN, "WORKSPACE_READ_ONLY", "Workspace changes are unavailable.");
    }

    public Image photo() {
        return readPhoto(auth.actor());
    }

    public Image memberPhoto(UUID workspace, UUID member) {
        auth.require(workspace, auth.actor(), false);
        return members.findByWorkspaceIdAndId(workspace, member)
                .filter(m -> m.state() == WorkspaceMember.State.ACTIVE)
                .map(m -> readPhoto(m.userId())).orElse(new Image(null));
    }

    public Image logo(UUID workspace) {
        auth.require(workspace, auth.actor(), false);
        return readLogo(workspace);
    }

    public Image clientLogo(String cookie, UUID project) {
        return readLogo(clients.require(cookie, project).workspace().id());
    }

    public Image savePhoto(byte[] png) {
        UUID user = auth.actor();
        if (png == null)
            jdbc.update("delete from collector.user_profile_images where user_id = ?", user);
        else
            jdbc.update("insert into collector.user_profile_images(user_id,png) values (?,?) on conflict (user_id) do update set png=excluded.png", user, png);
        return image(png);
    }

    public Image saveLogo(UUID workspace, byte[] png) {
        authorizeLogo(workspace);
        if (png == null)
            jdbc.update("delete from collector.workspace_brand_images where workspace_id = ?", workspace);
        else
            jdbc.update("insert into collector.workspace_brand_images(workspace_id,png) values (?,?) on conflict (workspace_id) do update set png=excluded.png", workspace, png);
        return image(png);
    }

    private Image readPhoto(UUID user) {
        return jdbc.query("select png from collector.user_profile_images where user_id = ?",
                (rs, row) -> image(rs.getBytes(1)), user).stream().findFirst().orElse(new Image(null));
    }

    private Image readLogo(UUID workspace) {
        return jdbc.query("select png from collector.workspace_brand_images where workspace_id = ?",
                (rs, row) -> image(rs.getBytes(1)), workspace).stream().findFirst().orElse(new Image(null));
    }

    private static Image image(byte[] png) {
        return new Image(png == null ? null : Base64.getEncoder().encodeToString(png));
    }
}
