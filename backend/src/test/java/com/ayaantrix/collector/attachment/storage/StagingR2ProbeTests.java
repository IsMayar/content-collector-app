package com.ayaantrix.collector.attachment.storage;

import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import static org.junit.jupiter.api.Assertions.*;

class StagingR2ProbeTests {
    @Test
    void restrictsProbeToExactPrivateStagingBucketsAndAccountEndpoint() {
        var env = new MockEnvironment();
        env.setActiveProfiles("staging");
        assertFalse(StagingR2Probe.permitted(env));
        env.withProperty("S3_BUCKET_STAGING", "asanshare-staging-quarantine")
                .withProperty("S3_BUCKET_PRIVATE", "asanshare-staging-private")
                .withProperty("S3_ENDPOINT", "https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com");
        assertTrue(StagingR2Probe.permitted(env));
        env.withProperty("S3_PUBLIC_ENDPOINT", "https://example.com");
        assertFalse(StagingR2Probe.permitted(env));
        env.withProperty("S3_PUBLIC_ENDPOINT", env.getProperty("S3_ENDPOINT"))
                .withProperty("collector.storage.enabled", "true");
        assertFalse(StagingR2Probe.permitted(env));
        env.withProperty("collector.storage.enabled", "false")
                .withProperty("collector.storage.worker-enabled", "true");
        assertFalse(StagingR2Probe.permitted(env));
        env.withProperty("collector.storage.worker-enabled", "false");
        env.setActiveProfiles("staging", "production");
        assertFalse(StagingR2Probe.permitted(env));
    }

    @Test
    void rejectsUnsafeEndpoints() {
        for (String url : new String[]{"", "http://localhost", "https://example.com",
                "https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com.evil.test",
                "https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com/path",
                "https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com?x=1"})
            assertFalse(StagingR2Probe.r2Endpoint(url));
    }
}
