package com.ayaantrix.collector.common;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;

/** Initial private staging only. No provider calls or customer uploads until separate acceptance. */
@Configuration(proxyBeanMethods = false)
@Profile("staging")
public class StagingSecurityConfiguration {
    public StagingSecurityConfiguration(Environment environment) {
        validate(environment);
    }

    static void validate(Environment env) {
        List<String> invalid = new ArrayList<>();
        if (!Arrays.equals(env.getActiveProfiles(), new String[]{"staging"}))
            invalid.add("staging must be the only active profile");
        if (!"https://staging.asanshare.com".equals(env.getProperty("collector.delivery.app-base-url", "")))
            invalid.add("APP_BASE_URL (exact staging origin)");
        for (String key : List.of("collector.auth.cookie-secure",
                "server.servlet.session.cookie.secure", "server.servlet.session.cookie.http-only",
                "PRODUCTION_AUTHENTICATED_INGRESS_ENABLED")) {
            if (!env.getProperty(key, Boolean.class, false)) invalid.add(key);
        }
        if (!"lax".equalsIgnoreCase(env.getProperty("server.servlet.session.cookie.same-site", "")))
            invalid.add("session cookie SameSite");
        if (!"cookie".equalsIgnoreCase(env.getProperty("server.servlet.session.tracking-modes", "")))
            invalid.add("session tracking mode");
        if (!"none".equals(env.getProperty("server.forward-headers-strategy", "")))
            invalid.add("forward headers must be disabled");
        for (String key : List.of("server.tomcat.remoteip.remote-ip-header",
                "server.tomcat.remoteip.protocol-header", "server.tomcat.remoteip.host-header",
                "server.tomcat.remoteip.port-header", "server.tomcat.remoteip.trusted-proxies")) {
            if (!env.getProperty(key, "").isBlank()) invalid.add(key);
        }
        if (!"single-instance".equals(env.getProperty("collector.production.session-mode", "")))
            invalid.add("PRODUCTION_SESSION_MODE (single-instance)");
        for (String key : List.of("spring.datasource.url", "spring.datasource.username",
                "spring.datasource.password", "collector.jwt.private-key", "collector.jwt.public-keys",
                "collector.jwt.key-id", "collector.jwt.issuer", "collector.jwt.audience",
                "collector.auth.token-hash-pepper", "collector.delivery.encryption-key",
                "collector.delivery.key-id", "PRODUCTION_INGRESS_TOKEN")) {
            if (env.getProperty(key, "").isBlank()) invalid.add(key);
        }
        for (String key : List.of("collector.delivery.dev-inbox", "collector.delivery.worker-enabled",
                "collector.delivery.resend-enabled", "collector.storage.enabled",
                "collector.storage.worker-enabled", "collector.exports.worker-enabled",
                "collector.reminders.worker-enabled", "collector.reminders.email-enabled",
                "collector.reminders.reconciliation-enabled", "collector.deletion.worker-enabled",
                "collector.visibility.digest-worker-enabled", "collector.billing.enabled",
                "collector.billing.worker-enabled", "collector.billing.live-activation",
                "collector.sms.enabled", "collector.sms.worker-enabled", "collector.sms.onboarding-approved",
                "AI_ENABLED", "collector.ai.worker-enabled")) {
            if (env.getProperty(key, Boolean.class, false)) invalid.add(key + " must remain disabled");
        }
        if (!"SANDBOX".equals(env.getProperty("collector.billing.mode", "")))
            invalid.add("BILLING_MODE (SANDBOX)");
        if (!invalid.isEmpty())
            throw new IllegalStateException("Unsafe initial staging configuration: " + String.join("; ", invalid));
    }
}
