package com.ayaantrix.collector.attachment.storage;

import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import static org.junit.jupiter.api.Assertions.*;

class StagingVpsProbeTests {
    @Test
    void requiresOnlyStagingAndBothRemoteTransportsWithStorageDisabled() {
        var env = new MockEnvironment();
        env.setActiveProfiles("staging");
        assertFalse(StagingVpsProbe.permitted(env));
        env.withProperty("CLAMAV_TRANSPORT", "ssh").withProperty("IMAGE_WORKER_TRANSPORT", "ssh");
        assertTrue(StagingVpsProbe.permitted(env));
        env.withProperty("collector.storage.enabled", "true");
        assertFalse(StagingVpsProbe.permitted(env));
        env.withProperty("collector.storage.enabled", "false").withProperty("collector.storage.worker-enabled", "true");
        assertFalse(StagingVpsProbe.permitted(env));
        env.withProperty("collector.storage.worker-enabled", "false");
        env.withProperty("IMAGE_PROCESSING_MODE", "original-only");
        assertFalse(StagingVpsProbe.permitted(env));
        env.withProperty("IMAGE_PROCESSING_MODE", "sandboxed");
        env.setActiveProfiles("staging", "production");
        assertFalse(StagingVpsProbe.permitted(env));
    }

    @Test
    void validatesSyntheticOutputDimensions() throws Exception {
        byte[] png = SandboxedImageProcessorTests.png(480, 360);
        StagingVpsProbe.requireDimensions(png, 480, 360);
        assertThrows(java.io.IOException.class, () -> StagingVpsProbe.requireDimensions(png, 480, 359));
    }
}
