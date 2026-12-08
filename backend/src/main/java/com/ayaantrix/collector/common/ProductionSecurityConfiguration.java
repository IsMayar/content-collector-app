package com.ayaantrix.collector.common;

import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;

/** Fail closed on unsafe explicitly selected production configuration. Never print values. */
@Configuration(proxyBeanMethods = false)
@Profile("production")
public class ProductionSecurityConfiguration {
    public ProductionSecurityConfiguration(Environment environment) {
        validate(environment);
    }

    static void validate(Environment env) {
        List<String> invalid = new ArrayList<>();
        if (env.matchesProfiles("dev", "test")) invalid.add("production cannot use dev/test profiles");
        if (!validOrigin(env.getProperty("collector.delivery.app-base-url", "")))
            invalid.add("APP_BASE_URL (public HTTPS origin)");
        if (!validOrigin(env.getProperty("S3_PUBLIC_ENDPOINT", "")))
            invalid.add("S3_PUBLIC_ENDPOINT (public HTTPS origin)");
        for (String property : List.of(
                "collector.auth.cookie-secure",
                "server.servlet.session.cookie.secure",
                "server.servlet.session.cookie.http-only",
                "collector.delivery.worker-enabled",
                "collector.delivery.resend-enabled",
                "collector.storage.enabled",
                "collector.storage.worker-enabled",
                "collector.exports.worker-enabled",
                "collector.reminders.worker-enabled",
                "collector.reminders.email-enabled",
                "collector.deletion.worker-enabled")) {
            if (!env.getProperty(property, Boolean.class, false)) invalid.add(property);
        }
        if (env.getProperty("collector.delivery.dev-inbox", Boolean.class, false))
            invalid.add("development inbox must be disabled");
        if (!"lax".equalsIgnoreCase(env.getProperty("server.servlet.session.cookie.same-site", "")))
            invalid.add("session cookie SameSite");
        if (!"cookie".equalsIgnoreCase(env.getProperty("server.servlet.session.tracking-modes", "")))
            invalid.add("session tracking mode");
        String forwarding = env.getProperty("server.forward-headers-strategy", "");
        if ("native".equalsIgnoreCase(forwarding)) {
            if (!validProxyPattern(env.getProperty("server.tomcat.remoteip.internal-proxies", ""))
                    || !"X-Forwarded-For".equalsIgnoreCase(env.getProperty("server.tomcat.remoteip.remote-ip-header", ""))
                    || !"X-Forwarded-Proto".equalsIgnoreCase(env.getProperty("server.tomcat.remoteip.protocol-header", ""))
                    || !env.getProperty("server.tomcat.remoteip.trusted-proxies", "").isBlank()
                    || !env.getProperty("server.tomcat.remoteip.host-header", "").isBlank()
                    || !env.getProperty("server.tomcat.remoteip.port-header", "").isBlank())
                invalid.add("forward headers require exact trusted ingress addresses and approved headers");
        } else if (!"none".equalsIgnoreCase(forwarding)
                || !env.getProperty("server.tomcat.remoteip.remote-ip-header", "").isBlank()
                || !env.getProperty("server.tomcat.remoteip.protocol-header", "").isBlank())
            invalid.add("forward headers must use none or explicitly restricted native forwarding");
        if (!"single-instance".equals(env.getProperty("collector.production.session-mode", "")))
            invalid.add("PRODUCTION_SESSION_MODE (single-instance)");
        for (String property : List.of(
                "spring.datasource.url", "spring.datasource.username", "spring.datasource.password",
                "collector.jwt.private-key", "collector.jwt.public-keys", "collector.jwt.key-id",
                "collector.jwt.issuer", "collector.jwt.audience", "collector.auth.token-hash-pepper",
                "collector.delivery.encryption-key", "collector.delivery.key-id",
                "collector.delivery.resend-api-key", "collector.delivery.resend-from",
                "collector.reminders.resend-api-key", "collector.reminders.from",
                "collector.reminders.webhook-secret", "collector.reminders.webhook-url")) {
            if (env.getProperty(property, "").isBlank()) invalid.add(property);
        }
        if (env.getProperty("collector.billing.enabled", Boolean.class, false)
                && (!"LIVE".equals(env.getProperty("collector.billing.mode", ""))
                || !env.getProperty("collector.billing.live-activation", Boolean.class, false)))
            invalid.add("production billing must use explicitly activated LIVE mode");
        if (!invalid.isEmpty())
            throw new IllegalStateException("Unsafe production configuration: " + String.join("; ", invalid));
    }

    /** Only literal IPv4 alternatives with escaped dots; no ranges, wildcard or trust-all regex. */
    static boolean validProxyPattern(String value) {
        String[] entries = value.split("\\|", -1);
        if (entries.length == 0 || entries.length > 16) return false;
        for (String entry : entries) {
            String ip = entry.replace("\\.", ".");
            if (!entry.equals(ip.replace(".", "\\."))) return false;
            String[] parts = ip.split("\\.", -1);
            if (parts.length != 4) return false;
            for (String part : parts) {
                if (!part.matches("0|[1-9][0-9]{0,2}") || Integer.parseInt(part) > 255)
                    return false;
            }
        }
        return true;
    }

    static boolean validOrigin(String value) {
        try {
            URI uri = URI.create(value);
            String host = uri.getHost();
            if (host == null) return false;
            host = host.toLowerCase(Locale.ROOT);
            return "https".equalsIgnoreCase(uri.getScheme())
                    && host.matches("[a-z0-9-]+(\\.[a-z0-9-]+)+")
                    && !host.matches("[0-9.]+")
                    && !host.endsWith(".localhost") && !host.endsWith(".local")
                    && !host.endsWith(".test") && !host.endsWith(".invalid")
                    && !host.endsWith(".internal") && !host.endsWith(".example")
                    && uri.getUserInfo() == null && uri.getQuery() == null
                    && uri.getFragment() == null
                    && (uri.getPath().isEmpty() || "/".equals(uri.getPath()))
                    && (uri.getPort() == -1 || uri.getPort() == 443);
        } catch (IllegalArgumentException ex) {
            return false;
        }
    }
}
