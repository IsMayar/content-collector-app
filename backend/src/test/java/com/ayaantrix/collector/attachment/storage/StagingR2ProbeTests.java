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
    @Test
    void acceptsOnlyObservedAuthorization400OrExplicit401And403() {
        String error = "<Error><Code>InvalidArgument</Code><Message>Authorization</Message></Error>";
        assertTrue(StagingR2Probe.unsignedDenied(400, bytes(
                "<?xml version=\"1.0\" encoding=\"UTF-8\"?>" + error)));
        assertTrue(StagingR2Probe.unsignedDenied(400, bytes(error)));
        assertTrue(StagingR2Probe.unsignedDenied(401, null));
        assertTrue(StagingR2Probe.unsignedDenied(403, null));

        for (int status : new int[]{200, 204, 301, 302, 404, 429, 500})
            assertFalse(StagingR2Probe.unsignedDenied(status, bytes(error)));
        assertFalse(StagingR2Probe.unsignedDenied(400, null));
        for (String body : new String[]{"", "Authorization", "<html>Bad Request</html>",
                "<Error><Code>InvalidArgument</Code><Message>Invalid bucket</Message></Error>",
                "<Error><Code>BadDigest</Code><Message>Authorization</Message></Error>",
                error + "unexpected", " ".repeat(1025) + error})
            assertFalse(StagingR2Probe.unsignedDenied(400, bytes(body)));
    }

    private static byte[] bytes(String value) {
        return value.getBytes(java.nio.charset.StandardCharsets.US_ASCII);
    }
}
