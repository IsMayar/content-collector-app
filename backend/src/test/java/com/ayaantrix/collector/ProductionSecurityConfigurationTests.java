package com.ayaantrix.collector.common;

import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import static org.junit.jupiter.api.Assertions.*;

class ProductionSecurityConfigurationTests {
    private MockEnvironment configured() {
        var env = new MockEnvironment();
        env.setActiveProfiles("production");
        env.setProperty("collector.delivery.app-base-url", "https://collector.example.com");
        env.setProperty("S3_PUBLIC_ENDPOINT", "https://storage.example.com");
        for (String key : java.util.List.of(
                "collector.auth.cookie-secure", "server.servlet.session.cookie.secure",
                "server.servlet.session.cookie.http-only", "collector.delivery.worker-enabled",
                "collector.delivery.resend-enabled", "collector.storage.enabled",
                "collector.storage.worker-enabled", "collector.exports.worker-enabled",
                "collector.reminders.worker-enabled", "collector.reminders.email-enabled",
                "collector.deletion.worker-enabled")) env.setProperty(key, "true");
        for (String key : java.util.List.of(
                "spring.datasource.url", "spring.datasource.username", "spring.datasource.password",
                "collector.jwt.private-key", "collector.jwt.public-keys", "collector.jwt.key-id",
                "collector.jwt.issuer", "collector.jwt.audience", "collector.auth.token-hash-pepper",
                "collector.delivery.encryption-key", "collector.delivery.key-id",
                "collector.delivery.resend-api-key", "collector.delivery.resend-from",
                "collector.reminders.resend-api-key", "collector.reminders.from",
                "collector.reminders.webhook-secret", "collector.reminders.webhook-url"))
            env.setProperty(key, "fixture");
        env.setProperty("server.servlet.session.cookie.same-site", "lax");
        env.setProperty("server.servlet.session.tracking-modes", "cookie");
        env.setProperty("server.forward-headers-strategy", "none");
        env.setProperty("collector.production.session-mode", "single-instance");
        return env;
    }

    @Test void acceptsExplicitSafeConfiguration() {
        assertDoesNotThrow(() -> ProductionSecurityConfiguration.validate(configured()));
    }

    @Test void rejectsUnsafeOrigins() {
        for (String origin : java.util.List.of("http://collector.example.com",
                "https://localhost", "https://127.0.0.1", "https://app.local",
                "https://app.test", "https://app.internal", "https://app.invalid",
                "https://app.example.com/path", "https://user@app.example.com",
                "https://app.example.com?x=1", "https://app.example.com:8443"))
            assertFalse(ProductionSecurityConfiguration.validOrigin(origin), origin);
        assertTrue(ProductionSecurityConfiguration.validOrigin("https://app.example.com"));
    }

    @Test void rejectsDevelopmentInboxProxyAndSessionMisconfiguration() {
        var env = configured();
        env.setActiveProfiles("production", "dev");
        env.setProperty("collector.delivery.dev-inbox", "true");
        env.setProperty("server.forward-headers-strategy", "framework");
        env.setProperty("collector.production.session-mode", "unverified");
        var error = assertThrows(IllegalStateException.class,
                () -> ProductionSecurityConfiguration.validate(env));
        assertTrue(error.getMessage().contains("dev/test"));
        assertTrue(error.getMessage().contains("development inbox"));
        assertTrue(error.getMessage().contains("forward headers"));
        assertTrue(error.getMessage().contains("PRODUCTION_SESSION_MODE"));
    }

    @Test void rejectsDisabledEssentialWorkersAndDoesNotLeakCredentials() {
        var env = configured();
        env.setProperty("collector.storage.worker-enabled", "false");
        env.setProperty("S3_PUBLIC_ENDPOINT", "http://127.0.0.1:8333");
        env.setProperty("collector.auth.cookie-secure", "false");
        env.setProperty("collector.jwt.private-key", "");
        env.setProperty("spring.datasource.password", "sensitive-fixture-value");
        var error = assertThrows(IllegalStateException.class,
                () -> ProductionSecurityConfiguration.validate(env));
        assertTrue(error.getMessage().contains("collector.storage.worker-enabled"));
        assertTrue(error.getMessage().contains("S3_PUBLIC_ENDPOINT"));
        assertTrue(error.getMessage().contains("collector.auth.cookie-secure"));
        assertTrue(error.getMessage().contains("collector.jwt.private-key"));
        assertFalse(error.getMessage().contains("sensitive-fixture-value"));
    }

    @Test void rejectsSandboxBillingInProductionButAllowsDisabledBilling() {
        var env = configured();
        env.setProperty("collector.billing.enabled", "true");
        env.setProperty("collector.billing.mode", "SANDBOX");
        assertThrows(IllegalStateException.class,
                () -> ProductionSecurityConfiguration.validate(env));
        env.setProperty("collector.billing.mode", "LIVE");
        env.setProperty("collector.billing.live-activation", "true");
        assertDoesNotThrow(() -> ProductionSecurityConfiguration.validate(env));
    }
    @Test void acceptsOnlyExactNativeProxyAddresses() {
        var env = configured();
        env.setProperty("server.forward-headers-strategy", "native");
        env.setProperty("server.tomcat.remoteip.remote-ip-header", "X-Forwarded-For");
        env.setProperty("server.tomcat.remoteip.protocol-header", "X-Forwarded-Proto");
        env.setProperty("server.tomcat.remoteip.internal-proxies", "10\\.0\\.0\\.8|10\\.0\\.0\\.9");
        assertDoesNotThrow(() -> ProductionSecurityConfiguration.validate(env));
        for (String pattern : java.util.List.of("", ".*", "10.0.0.8", "10\\.0\\.0\\.999",
                "10\\.0\\.0\\.8|.*", "10\\.0\\.0\\.0/24")) {
            env.setProperty("server.tomcat.remoteip.internal-proxies", pattern);
            assertThrows(IllegalStateException.class, () -> ProductionSecurityConfiguration.validate(env));
        }
        env.setProperty("server.tomcat.remoteip.internal-proxies", "10\\.0\\.0\\.8");
        env.setProperty("server.tomcat.remoteip.host-header", "X-Forwarded-Host");
        assertThrows(IllegalStateException.class, () -> ProductionSecurityConfiguration.validate(env));
    }
}
