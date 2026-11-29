package com.ayaantrix.collector.workspace.service;

import com.ayaantrix.collector.workspace.dto.WorkspaceTeamDtos.Invitation;
import org.junit.jupiter.api.Test;
import java.time.Instant;
import java.util.ArrayList;
import java.util.UUID;
import static org.assertj.core.api.Assertions.assertThat;

class WorkspaceInvitationSummariesTests {
    @Test void anOlderPendingInvitationIsNotHiddenByOneHundredHistoricalRecords() {
        var now=Instant.parse("2026-11-29T10:00:00Z");
        var newestFirst=new ArrayList<Invitation>();
        for(int i=0;i<105;i++) {
            newestFirst.add(new Invitation(UUID.randomUUID(),"past"+i+"@example.test",
                    now.minusSeconds(60),"REVOKED"));
        }
        var pending=new Invitation(UUID.randomUUID(),"old-pending@example.test",
                now.plusSeconds(86400),"PENDING");
        newestFirst.add(pending);
        var visible=WorkspaceInvitationService.visibleSummaries(newestFirst,now);
        assertThat(visible).hasSize(101);
        assertThat(visible).contains(pending);
        assertThat(visible.stream().filter(i->"REVOKED".equals(i.state())).count()).isEqualTo(100);
    }

    @Test void retainsAllPendingInvitationsAndDoesNotMislabelExpiredOnes() {
        var now=Instant.parse("2026-11-29T10:00:00Z");
        var newestFirst=new ArrayList<Invitation>();
        for(int i=0;i<110;i++) {
            newestFirst.add(new Invitation(UUID.randomUUID(),"pending"+i+"@example.test",
                    now.plusSeconds(3600),"PENDING"));
        }
        newestFirst.add(new Invitation(UUID.randomUUID(),"expired@example.test",
                now.minusSeconds(1),"PENDING"));
        var visible=WorkspaceInvitationService.visibleSummaries(newestFirst,now);
        assertThat(visible).hasSize(111);
        assertThat(visible.stream().filter(i->i.expiresAt().isAfter(now)).count()).isEqualTo(110);
    }
}
