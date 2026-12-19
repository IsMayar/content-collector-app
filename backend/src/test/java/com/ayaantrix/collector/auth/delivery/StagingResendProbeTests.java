package com.ayaantrix.collector.auth.delivery;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import static org.junit.jupiter.api.Assertions.*;

class StagingResendProbeTests {
    @Test
    void restrictsProbeToStagingSenderAndStableIdWithWorkersDisabled() {
        var env = new MockEnvironment();
        env.setActiveProfiles("staging");
        assertFalse(StagingResendProbe.permitted(env));
        env.withProperty("collector.delivery.resend-from", "AsanShare <notify@mail.staging.asanshare.com>")
                .withProperty("collector.delivery.resend-api-key", "re_fixture")
                .withProperty("ASANSHARE_STAGING_RESEND_PROBE_ID", "12345678-1234-1234-1234-123456789abc");
        assertTrue(StagingResendProbe.permitted(env));
        env.withProperty("collector.delivery.worker-enabled", "true");
        assertFalse(StagingResendProbe.permitted(env));
        env.withProperty("collector.delivery.worker-enabled", "false")
                .withProperty("collector.delivery.resend-from", "notify@example.com");
        assertFalse(StagingResendProbe.permitted(env));
        env.withProperty("collector.delivery.resend-from", "notify@mail.staging.asanshare.com");
        env.setActiveProfiles("staging", "production");
        assertFalse(StagingResendProbe.permitted(env));
    }

    @Test
    void payloadHasOnlyAuthorizedRecipientAndNoActionLinks() {
        var payload = StagingResendProbe.payload("notify@mail.staging.asanshare.com");
        assertEquals(List.of("sales@ayaantrix.com"), payload.get("to"));
        assertEquals(4, payload.size());
        assertFalse(payload.get("text").toString().contains("https://"));
    }
}
