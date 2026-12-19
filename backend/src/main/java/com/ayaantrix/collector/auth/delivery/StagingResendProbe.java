package com.ayaantrix.collector.auth.delivery;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.annotation.Profile;
import org.springframework.context.event.EventListener;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/** Explicitly authorized synthetic email only; no account tokens, routes or outbox changes. */
@Component
@Profile("staging & !production & !dev & !test")
@ConditionalOnProperty(name = "asanshare.staging.resend-probe", havingValue = "true")
final class StagingResendProbe {
    private static final Logger LOG = LoggerFactory.getLogger(StagingResendProbe.class);
    private static final String RECIPIENT = "sales@ayaantrix.com";
    private final Environment env;
    private final JsonMapper json;

    StagingResendProbe(Environment env, JsonMapper json) {
        this.env = env;
        this.json = json;
    }

    static boolean permitted(Environment env) {
        String from = env.getProperty("collector.delivery.resend-from", "");
        String key = env.getProperty("collector.delivery.resend-api-key", "");
        String id = env.getProperty("ASANSHARE_STAGING_RESEND_PROBE_ID", "");
        return Arrays.equals(env.getActiveProfiles(), new String[]{"staging"})
                && !env.getProperty("collector.delivery.resend-enabled", Boolean.class, false)
                && !env.getProperty("collector.delivery.worker-enabled", Boolean.class, false)
                && !env.getProperty("collector.reminders.email-enabled", Boolean.class, false)
                && !env.getProperty("collector.delivery.dev-inbox", Boolean.class, false)
                && key.matches("re_[A-Za-z0-9_-]+")
                && from.matches("(?:[A-Za-z0-9._%+-]+@mail\\.staging\\.asanshare\\.com|[A-Za-z0-9 ._-]+ <[A-Za-z0-9._%+-]+@mail\\.staging\\.asanshare\\.com>)")
                && id.matches("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}");
    }

    static Map<String, Object> payload(String from) {
        return Map.of("from", from, "to", List.of(RECIPIENT),
                "subject", "AsanShare staging email connectivity test",
                "text", "This is an authorized synthetic staging email. No account action or payment is required.");
    }

    @EventListener(ApplicationReadyEvent.class)
    void run() {
        if (!permitted(env)) {
            LOG.warn("ASANSHARE_RESEND_PROBE BLOCKED configuration");
            return;
        }
        try {
            // A stable operator-supplied UUID deduplicates provider requests during its
            // idempotency window. Disable the probe immediately after one attempt.
            String id = UUID.fromString(env.getRequiredProperty("ASANSHARE_STAGING_RESEND_PROBE_ID")).toString();
            var request = HttpRequest.newBuilder(URI.create("https://api.resend.com/emails"))
                    .timeout(Duration.ofSeconds(20))
                    .header("Authorization", "Bearer " + env.getRequiredProperty("collector.delivery.resend-api-key"))
                    .header("Idempotency-Key", "asanshare-staging-probe-" + id)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(
                            payload(env.getRequiredProperty("collector.delivery.resend-from")))))
                    .build();
            var http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5))
                    .followRedirects(HttpClient.Redirect.NEVER)
                    .proxy(HttpClient.Builder.NO_PROXY).build();
            var response = http.send(request, HttpResponse.BodyHandlers.ofInputStream());
            try (var body = response.body()) {
                int status = response.statusCode();
                if (status >= 200 && status < 300) {
                    byte[] bytes = body.readNBytes(65537);
                    if (bytes.length <= 65536 && !json.readTree(bytes).path("id").asText().isBlank()) {
                        LOG.info("ASANSHARE_RESEND_PROBE ACCEPTED");
                        return;
                    }
                } else if (status >= 400 && status < 500 && status != 408 && status != 409) {
                    LOG.warn("ASANSHARE_RESEND_PROBE REJECTED status={}", status);
                    return;
                }
                LOG.warn("ASANSHARE_RESEND_PROBE UNKNOWN");
            }
        } catch (Exception e) {
            if (e instanceof InterruptedException) Thread.currentThread().interrupt();
            LOG.warn("ASANSHARE_RESEND_PROBE UNKNOWN");
        }
    }
}
