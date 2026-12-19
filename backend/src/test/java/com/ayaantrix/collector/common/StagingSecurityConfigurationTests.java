package com.ayaantrix.collector.common;

import com.ayaantrix.collector.common.web.AuthenticatedIngressFilter;
import java.util.Base64;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.mock.env.MockEnvironment;
import static org.junit.jupiter.api.Assertions.*;

class StagingSecurityConfigurationTests {
    private MockEnvironment configured() {
        var env = new MockEnvironment();
        env.setActiveProfiles("staging");
        env.setProperty("collector.delivery.app-base-url", "https://staging.asanshare.com");
        for (String key : List.of("collector.auth.cookie-secure", "server.servlet.session.cookie.secure",
                "server.servlet.session.cookie.http-only", "PRODUCTION_AUTHENTICATED_INGRESS_ENABLED"))
            env.setProperty(key, "true");
        for (String key : List.of("spring.datasource.url", "spring.datasource.username",
                "spring.datasource.password", "collector.jwt.private-key", "collector.jwt.public-keys",
                "collector.jwt.key-id", "collector.jwt.issuer", "collector.jwt.audience",
                "collector.auth.token-hash-pepper", "collector.delivery.encryption-key",
                "collector.delivery.key-id")) env.setProperty(key, "fixture");
        env.setProperty("PRODUCTION_INGRESS_TOKEN", Base64.getEncoder().encodeToString(new byte[32]));
        env.setProperty("server.servlet.session.cookie.same-site", "lax");
        env.setProperty("server.servlet.session.tracking-modes", "cookie");
        env.setProperty("server.forward-headers-strategy", "none");
        env.setProperty("collector.production.session-mode", "single-instance");
        env.setProperty("collector.billing.mode", "SANDBOX");
        return env;
    }

    @Test void initialStagingStartsWithIngressFilterAndNoProductionGuard() {
        try (var ctx = new AnnotationConfigApplicationContext()) {
            ctx.setEnvironment(configured());
            ctx.register(StagingSecurityConfiguration.class, ProductionSecurityConfiguration.class,
                    AuthenticatedIngressFilter.class);
            ctx.refresh();
            assertNotNull(ctx.getBean(AuthenticatedIngressFilter.class));
            assertNotNull(ctx.getBean(StagingSecurityConfiguration.class));
            assertTrue(ctx.getBeansOfType(ProductionSecurityConfiguration.class).isEmpty());
        }
    }

    @Test void rejectsDisabledIngressAndMixedProfiles() {
        var env = configured();
        env.setProperty("PRODUCTION_AUTHENTICATED_INGRESS_ENABLED", "false");
        assertThrows(IllegalStateException.class, () -> StagingSecurityConfiguration.validate(env));
        env.setProperty("PRODUCTION_AUTHENTICATED_INGRESS_ENABLED", "true");
        env.setActiveProfiles("staging", "production");
        assertThrows(IllegalStateException.class, () -> StagingSecurityConfiguration.validate(env));
        env.setActiveProfiles("staging", "dev");
        assertThrows(IllegalStateException.class, () -> StagingSecurityConfiguration.validate(env));
    }

    @Test void rejectsProviderAndWorkerActivation() {
        for (String key : List.of("collector.storage.enabled", "collector.storage.worker-enabled",
                "collector.delivery.dev-inbox", "collector.delivery.resend-enabled",
                "collector.delivery.worker-enabled", "collector.exports.worker-enabled",
                "collector.reminders.email-enabled", "collector.reminders.worker-enabled",
                "collector.reminders.reconciliation-enabled", "collector.deletion.worker-enabled",
                "collector.visibility.digest-worker-enabled", "collector.billing.enabled",
                "collector.billing.worker-enabled", "collector.billing.live-activation",
                "collector.sms.enabled", "collector.sms.worker-enabled", "collector.sms.onboarding-approved",
                "AI_ENABLED", "collector.ai.worker-enabled")) {
            var env = configured().withProperty(key, "true");
            assertThrows(IllegalStateException.class, () -> StagingSecurityConfiguration.validate(env), key);
        }
        var live = configured().withProperty("collector.billing.mode", "LIVE");
        assertThrows(IllegalStateException.class, () -> StagingSecurityConfiguration.validate(live));
    }

    @Test void rejectsWrongOriginForwardingAndMissingCredentialsWithoutLeakingSecrets() {
        var env = configured().withProperty("collector.delivery.app-base-url", "https://asanshare.com")
                .withProperty("server.forward-headers-strategy", "native")
                .withProperty("collector.jwt.private-key", "")
                .withProperty("spring.datasource.password", "secret-test-value");
        var error = assertThrows(IllegalStateException.class, () -> StagingSecurityConfiguration.validate(env));
        assertTrue(error.getMessage().contains("APP_BASE_URL"));
        assertTrue(error.getMessage().contains("collector.jwt.private-key"));
        assertFalse(error.getMessage().contains("secret-test-value"));
    }

    private MockEnvironment approvedAccountDelivery() {
        return configured()
                .withProperty("ASANSHARE_STAGING_ACCOUNT_DELIVERY_APPROVED", "true")
                .withProperty("collector.delivery.worker-enabled", "true")
                .withProperty("collector.delivery.resend-enabled", "true")
                .withProperty("collector.delivery.resend-api-key", "fixture-provider-key")
                .withProperty("collector.delivery.resend-from", "AsanShare <no-reply@mail.staging.asanshare.com>");
    }

    @Test void permitsOnlyApprovedStagingAccountDelivery() {
        assertDoesNotThrow(() -> StagingSecurityConfiguration.validate(approvedAccountDelivery()));
        var disabled = approvedAccountDelivery().withProperty("collector.delivery.worker-enabled", "false")
                .withProperty("collector.delivery.resend-enabled", "false");
        assertDoesNotThrow(() -> StagingSecurityConfiguration.validate(disabled));
        for (String key : List.of("collector.delivery.dev-inbox", "collector.storage.enabled",
                "collector.storage.worker-enabled", "collector.reminders.email-enabled",
                "collector.billing.enabled", "collector.billing.live-activation", "collector.sms.enabled",
                "AI_ENABLED", "collector.exports.worker-enabled")) {
            var env = approvedAccountDelivery().withProperty(key, "true");
            assertThrows(IllegalStateException.class, () -> StagingSecurityConfiguration.validate(env), key);
        }
    }

    @Test void rejectsIncompleteUnapprovedOrWrongSenderDelivery() {
        for (String key : List.of("ASANSHARE_STAGING_ACCOUNT_DELIVERY_APPROVED",
                "collector.delivery.worker-enabled", "collector.delivery.resend-enabled")) {
            var env = approvedAccountDelivery().withProperty(key, "false");
            assertThrows(IllegalStateException.class, () -> StagingSecurityConfiguration.validate(env), key);
        }
        var missingKey = approvedAccountDelivery().withProperty("collector.delivery.resend-api-key", "");
        assertThrows(IllegalStateException.class, () -> StagingSecurityConfiguration.validate(missingKey));
        var sender = approvedAccountDelivery().withProperty("collector.delivery.resend-from", "wrong-sender@example.test");
        var failure = assertThrows(IllegalStateException.class, () -> StagingSecurityConfiguration.validate(sender));
        assertFalse(failure.getMessage().contains("fixture-provider-key"));
        assertFalse(failure.getMessage().contains("wrong-sender@example.test"));
        var wrongOrigin = approvedAccountDelivery().withProperty("collector.delivery.app-base-url", "https://asanshare.com");
        assertThrows(IllegalStateException.class, () -> StagingSecurityConfiguration.validate(wrongOrigin));
    }

    private MockEnvironment approvedStorage() {
        String endpoint = "https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com";
        return approvedAccountDelivery()
                .withProperty("ASANSHARE_STAGING_STORAGE_APPROVED", "true")
                .withProperty("collector.storage.enabled", "true")
                .withProperty("collector.storage.worker-enabled", "true")
                .withProperty("S3_ENDPOINT", endpoint)
                .withProperty("S3_PUBLIC_ENDPOINT", endpoint)
                .withProperty("S3_REGION", "auto")
                .withProperty("S3_BUCKET_STAGING", "asanshare-staging-quarantine")
                .withProperty("S3_BUCKET_PRIVATE", "asanshare-staging-private")
                .withProperty("S3_ACCESS_KEY", "fixture-access")
                .withProperty("S3_SECRET_KEY", "fixture-secret")
                .withProperty("CLAMAV_TRANSPORT", "ssh")
                .withProperty("IMAGE_WORKER_TRANSPORT", "ssh")
                .withProperty("IMAGE_PROCESSING_MODE", "sandboxed")
                .withProperty("SECURITY_VPS_HOST", "scanner.example.test")
                .withProperty("SECURITY_VPS_PORT", "2222")
                .withProperty("SECURITY_VPS_KEY_FILE", "/run/fixture/key")
                .withProperty("SECURITY_VPS_KNOWN_HOSTS_FILE", "/run/fixture/known_hosts");
    }

    @Test void permitsOnlyExplicitStorageAndSeparateExportApproval() {
        assertDoesNotThrow(() -> StagingSecurityConfiguration.validate(approvedStorage()));
        var exports = approvedStorage().withProperty("collector.exports.worker-enabled", "true");
        assertThrows(IllegalStateException.class, () -> StagingSecurityConfiguration.validate(exports));
        exports.setProperty("ASANSHARE_STAGING_EXPORTS_APPROVED", "true");
        assertDoesNotThrow(() -> StagingSecurityConfiguration.validate(exports));
        exports.setProperty("collector.storage.enabled", "false");
        exports.setProperty("collector.storage.worker-enabled", "false");
        assertThrows(IllegalStateException.class, () -> StagingSecurityConfiguration.validate(exports));
        for (String key : List.of("ASANSHARE_STAGING_STORAGE_APPROVED", "collector.storage.enabled",
                "collector.storage.worker-enabled")) {
            var env = approvedStorage().withProperty(key, "false");
            assertThrows(IllegalStateException.class, () -> StagingSecurityConfiguration.validate(env), key);
        }
    }

    @Test void rejectsUnverifiedStorageTopologyAndLeavesOtherWorkersDisabled() {
        for (String key : List.of("S3_ENDPOINT", "S3_PUBLIC_ENDPOINT", "S3_REGION",
                "S3_BUCKET_STAGING", "S3_BUCKET_PRIVATE", "S3_ACCESS_KEY", "S3_SECRET_KEY",
                "CLAMAV_TRANSPORT", "IMAGE_WORKER_TRANSPORT", "IMAGE_PROCESSING_MODE",
                "SECURITY_VPS_HOST", "SECURITY_VPS_KEY_FILE", "SECURITY_VPS_KNOWN_HOSTS_FILE")) {
            var env = approvedStorage().withProperty(key, "");
            var failure = assertThrows(IllegalStateException.class, () -> StagingSecurityConfiguration.validate(env), key);
            assertFalse(failure.getMessage().contains("fixture-secret"));
        }
        for (String endpoint : List.of("http://127.0.0.1:8333", "https://test.r2.dev",
                "https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com/bucket")) {
            var env = approvedStorage().withProperty("S3_ENDPOINT", endpoint)
                    .withProperty("S3_PUBLIC_ENDPOINT", endpoint);
            assertThrows(IllegalStateException.class, () -> StagingSecurityConfiguration.validate(env));
        }
        var invalidMode = approvedStorage().withProperty("IMAGE_PROCESSING_MODE", "original-only");
        assertThrows(IllegalStateException.class, () -> StagingSecurityConfiguration.validate(invalidMode));
        for (String key : List.of("asanshare.staging.r2-probe", "ASANSHARE_STAGING_VPS_PROBE",
                "collector.delivery.dev-inbox", "collector.reminders.worker-enabled",
                "collector.reminders.email-enabled", "collector.reminders.reconciliation-enabled",
                "collector.deletion.worker-enabled", "collector.billing.enabled", "collector.sms.enabled",
                "collector.sms.worker-enabled", "AI_ENABLED", "collector.ai.worker-enabled")) {
            var env = approvedStorage().withProperty(key, "true");
            assertThrows(IllegalStateException.class, () -> StagingSecurityConfiguration.validate(env), key);
        }
    }
}
