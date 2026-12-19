package com.ayaantrix.collector.common;

import java.net.URI;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;

/** Private staging only. Account delivery, storage and exports each require explicit acceptance. */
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
        validateAccountDelivery(env, invalid);
        validateStorage(env, invalid);
        for (String key : List.of("collector.delivery.dev-inbox",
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
            throw new IllegalStateException("Unsafe staging configuration: " + String.join("; ", invalid));
    }
    private static void validateAccountDelivery(Environment env, List<String> invalid) {
        boolean worker = env.getProperty("collector.delivery.worker-enabled", Boolean.class, false);
        boolean resend = env.getProperty("collector.delivery.resend-enabled", Boolean.class, false);
        boolean approved = env.getProperty("ASANSHARE_STAGING_ACCOUNT_DELIVERY_APPROVED", Boolean.class, false);
        if (!worker && !resend) return;
        if (!approved) {
            if (worker) invalid.add("collector.delivery.worker-enabled must remain disabled");
            if (resend) invalid.add("collector.delivery.resend-enabled must remain disabled");
            return;
        }
        if (!worker || !resend)
            invalid.add("staging transactional delivery requires both worker and Resend");
        if (env.getProperty("collector.delivery.resend-api-key", "").isBlank())
            invalid.add("collector.delivery.resend-api-key");
        if (!"AsanShare <no-reply@mail.staging.asanshare.com>".equals(
                env.getProperty("collector.delivery.resend-from", "")))
            invalid.add("collector.delivery.resend-from (verified staging identity)");
    }

    private static void validateStorage(Environment env, List<String> invalid) {
        boolean storage = env.getProperty("collector.storage.enabled", Boolean.class, false);
        boolean worker = env.getProperty("collector.storage.worker-enabled", Boolean.class, false);
        boolean exports = env.getProperty("collector.exports.worker-enabled", Boolean.class, false);
        if (!storage && !worker && !exports) return;
        if (!env.getProperty("ASANSHARE_STAGING_STORAGE_APPROVED", Boolean.class, false))
            invalid.add("ASANSHARE_STAGING_STORAGE_APPROVED");
        if (!storage || !worker)
            invalid.add("staging storage requires both storage and processing worker");
        if (exports && !env.getProperty("ASANSHARE_STAGING_EXPORTS_APPROVED", Boolean.class, false))
            invalid.add("ASANSHARE_STAGING_EXPORTS_APPROVED");
        String endpoint = env.getProperty("S3_ENDPOINT", "");
        if (!r2Endpoint(endpoint) || !endpoint.equals(env.getProperty("S3_PUBLIC_ENDPOINT", "")))
            invalid.add("S3_ENDPOINT/S3_PUBLIC_ENDPOINT (same HTTPS R2 S3 origin)");
        if (!"auto".equals(env.getProperty("S3_REGION", "")))
            invalid.add("S3_REGION (auto)");
        if (!"asanshare-staging-quarantine".equals(env.getProperty("S3_BUCKET_STAGING", ""))
                || !"asanshare-staging-private".equals(env.getProperty("S3_BUCKET_PRIVATE", "")))
            invalid.add("staging R2 bucket names");
        if (!"ssh".equals(env.getProperty("CLAMAV_TRANSPORT", ""))
                || !"ssh".equals(env.getProperty("IMAGE_WORKER_TRANSPORT", ""))
                || !"sandboxed".equals(env.getProperty("IMAGE_PROCESSING_MODE", "")))
            invalid.add("staging requires SSH malware scanning and sandboxed SSH image processing");
        for (String key : List.of("S3_ACCESS_KEY", "S3_SECRET_KEY", "SECURITY_VPS_HOST",
                "SECURITY_VPS_KEY_FILE", "SECURITY_VPS_KNOWN_HOSTS_FILE")) {
            if (env.getProperty(key, "").isBlank()) invalid.add(key);
        }
        int port = env.getProperty("SECURITY_VPS_PORT", Integer.class, 22);
        if (port < 1 || port > 65535) invalid.add("SECURITY_VPS_PORT");
        for (String probe : List.of("asanshare.staging.r2-probe", "asanshare.staging.vps-probe",
                "ASANSHARE_STAGING_R2_PROBE", "ASANSHARE_STAGING_VPS_PROBE")) {
            if (env.getProperty(probe, Boolean.class, false))
                invalid.add("synthetic storage and VPS probes must remain disabled during active storage");
        }
    }

    private static boolean r2Endpoint(String value) {
        try {
            URI uri = URI.create(value);
            return "https".equals(uri.getScheme()) && uri.getHost() != null
                    && uri.getHost().matches("[a-f0-9]{32}\\.r2\\.cloudflarestorage\\.com")
                    && uri.getUserInfo() == null && uri.getQuery() == null
                    && uri.getFragment() == null && uri.getPort() == -1
                    && (uri.getPath().isEmpty() || uri.getPath().equals("/"));
        } catch (IllegalArgumentException ex) {
            return false;
        }
    }
}
