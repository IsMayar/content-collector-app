package com.ayaantrix.collector.attachment.storage;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Arrays;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.annotation.Profile;
import org.springframework.context.event.EventListener;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

/** Default-off synthetic staging probe. Never accepts a request, key, or payload from a user. */
@Component
@Profile("staging & !production & !dev & !test")
@ConditionalOnProperty(name = "asanshare.staging.r2-probe", havingValue = "true")
final class StagingR2Probe {
    private static final Logger LOG = LoggerFactory.getLogger(StagingR2Probe.class);
    private final Environment env;

    StagingR2Probe(Environment env) {
        this.env = env;
    }

    static boolean permitted(Environment env) {
        return Arrays.equals(env.getActiveProfiles(), new String[]{"staging"})
                && !env.getProperty("collector.storage.enabled", Boolean.class, false)
                && !env.getProperty("collector.storage.worker-enabled", Boolean.class, false)
                && "asanshare-staging-quarantine".equals(env.getProperty("S3_BUCKET_STAGING"))
                && "asanshare-staging-private".equals(env.getProperty("S3_BUCKET_PRIVATE"))
                && r2Endpoint(env.getProperty("S3_ENDPOINT", ""))
                && env.getProperty("S3_ENDPOINT", "").equals(
                        env.getProperty("S3_PUBLIC_ENDPOINT", env.getProperty("S3_ENDPOINT", "")));
    }

    static boolean r2Endpoint(String value) {
        try {
            URI uri = URI.create(value);
            return "https".equals(uri.getScheme()) && uri.getHost() != null
                    && uri.getHost().matches("[a-f0-9]{32}\\.r2\\.cloudflarestorage\\.com")
                    && uri.getUserInfo() == null && uri.getQuery() == null
                    && uri.getFragment() == null && uri.getPort() == -1
                    && (uri.getPath().isEmpty() || uri.getPath().equals("/"));
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    private static URI signedUri(String value, Environment env) {
        URI uri = URI.create(value);
        URI endpoint = URI.create(env.getRequiredProperty("S3_ENDPOINT"));
        if (!"https".equals(uri.getScheme()) || !endpoint.getHost().equals(uri.getHost())
                || uri.getPort() != -1 || uri.getUserInfo() != null || uri.getFragment() != null)
            throw new IllegalStateException("Unexpected signed endpoint");
        return uri;
    }

    // Only fixed allowlisted categories; never emit provider messages, URLs, or identifiers.
    static String category(Exception e) {
        if (e instanceof software.amazon.awssdk.services.s3.model.S3Exception s3) {
            String code = s3.awsErrorDetails() == null ? "" : s3.awsErrorDetails().errorCode();
            String safe = code == null ? "other" : switch (code) {
                case "AccessDenied", "InvalidAccessKeyId", "SignatureDoesNotMatch",
                        "NoSuchBucket", "NoSuchKey", "InvalidArgument", "InvalidRequest",
                        "AuthorizationHeaderMalformed", "RequestTimeTooSkewed", "BadDigest",
                        "NotImplemented" -> code;
                default -> "other";
            };
            return "s3-" + s3.statusCode() + "-" + safe;
        }
        if (e instanceof software.amazon.awssdk.core.exception.SdkClientException) return "sdk-client";
        if (e instanceof java.net.http.HttpTimeoutException) return "http-timeout";
        if (e instanceof java.io.IOException) return "io";
        if (e instanceof IllegalArgumentException) return "invalid-argument";
        if (e instanceof IllegalStateException) return "state";
        return "other";
    }

    // Cloudflare R2 returned this exact XML for a fully unsigned request in both staging buckets.
    // Never interpret a generic 400 (or an unrelated provider error) as proof of authorization denial.
    static boolean unsignedDenied(int status, byte[] body) {
        if (status == 401 || status == 403) return true;
        if (status != 400 || body == null || body.length > 1024) return false;
        String xml = new String(body, StandardCharsets.US_ASCII).strip();
        String error = "<Error><Code>InvalidArgument</Code><Message>Authorization</Message></Error>";
        return xml.equals(error)
                || xml.equals("<?xml version=\"1.0\" encoding=\"UTF-8\"?>" + error);
    }

    private static void verifyUnsigned(HttpClient http, URI signed, String bucketRole)
            throws java.io.IOException, InterruptedException {
        URI unsigned = URI.create(signed.getScheme() + "://" + signed.getHost() + signed.getRawPath());
        var denied = http.send(HttpRequest.newBuilder(unsigned).timeout(Duration.ofSeconds(30))
                .GET().build(), HttpResponse.BodyHandlers.ofInputStream());
        boolean rejected;
        try (var in = denied.body()) {
            byte[] body = denied.statusCode() == 400 ? in.readNBytes(1025) : null;
            rejected = unsignedDenied(denied.statusCode(), body);
        }
        LOG.info("ASANSHARE_R2_PROBE unsigned-{} status={} authorization-denied={}",
                bucketRole, denied.statusCode(), rejected);
        if (!rejected) throw new IllegalStateException("Unsigned access not explicitly denied");
    }

    @EventListener(ApplicationReadyEvent.class)
    void run() {
        if (!permitted(env)) {
            LOG.warn("ASANSHARE_R2_PROBE BLOCKED configuration");
            return;
        }
        UUID id = UUID.randomUUID();
        String key = "synthetic-staging-probes/" + id + ".txt";
        byte[] data = "AsanShare synthetic R2 verification fixture".getBytes(StandardCharsets.US_ASCII);
        String phase = "configuration";
        boolean passed = false;
        boolean cleaned = false;
        try (var storage = new S3PrivateObjectStorage(env, true)) {
            try {
                var http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10))
                        .followRedirects(HttpClient.Redirect.NEVER)
                        .proxy(HttpClient.Builder.NO_PROXY).build();
                phase = "quarantine";
                var signed = storage.upload(key, data.length, "text/plain", id, Duration.ofMinutes(2));
                var put = HttpRequest.newBuilder(signedUri(signed.url(), env))
                        .timeout(Duration.ofSeconds(30)).PUT(HttpRequest.BodyPublishers.ofByteArray(data));
                signed.headers().forEach(put::header);
                var uploaded = http.send(put.build(), HttpResponse.BodyHandlers.discarding());
                LOG.info("ASANSHARE_R2_PROBE signed-put status={}", uploaded.statusCode());
                if (uploaded.statusCode() != 200 || storage.head(key).bytes() != data.length
                        || !"text/plain".equals(storage.head(key).contentType())
                        || !Arrays.equals(data, storage.read(key, data.length)))
                    throw new IllegalStateException("Quarantine verification failed");
                LOG.info("ASANSHARE_R2_PROBE PASS quarantine");
                phase = "private";
                storage.put(key, data, "text/plain");
                var head = storage.headPrivate(key);
                if (head.bytes() != data.length || !"application/octet-stream".equals(head.contentType()))
                    throw new IllegalStateException("Private metadata mismatch");
                try (var in = storage.openPrivate(key)) {
                    if (!Arrays.equals(data, in.readNBytes(data.length + 1)))
                        throw new IllegalStateException("Private read mismatch");
                }
                LOG.info("ASANSHARE_R2_PROBE PASS private");
                phase = "download";
                URI download = signedUri(storage.download(key, "synthetic.txt", "text/plain",
                        Duration.ofMinutes(2)), env);
                var result = http.send(HttpRequest.newBuilder(download).timeout(Duration.ofSeconds(30))
                        .GET().build(), HttpResponse.BodyHandlers.ofInputStream());
                try (var in = result.body()) {
                    if (result.statusCode() != 200 || !Arrays.equals(data, in.readNBytes(data.length + 1)))
                        throw new IllegalStateException("Signed download mismatch");
                }
                LOG.info("ASANSHARE_R2_PROBE PASS download");
                // Both known synthetic objects must reject access without their signatures.
                phase = "unsigned";
                verifyUnsigned(http, signedUri(signed.url(), env), "quarantine");
                verifyUnsigned(http, download, "private");
                LOG.info("ASANSHARE_R2_PROBE PASS unsigned-denied");
                passed = true;
            } finally {
                boolean quarantineClean = false, privateClean = false;
                try {
                    storage.deleteStaging(key);
                    quarantineClean = true;
                } catch (RuntimeException e) {
                    LOG.error("ASANSHARE_R2_PROBE FAIL quarantine-cleanup {}", category(e));
                }
                try {
                    storage.deletePrivate(key);
                    privateClean = true;
                } catch (RuntimeException e) {
                    LOG.error("ASANSHARE_R2_PROBE FAIL private-cleanup {}", category(e));
                }
                cleaned = quarantineClean && privateClean;
            }
            if (passed && cleaned) LOG.info("ASANSHARE_R2_PROBE COMPLETE");
        } catch (Exception e) {
            if (e instanceof InterruptedException) Thread.currentThread().interrupt();
            // No signed URL, response body, credentials or exception text in logs.
            LOG.error("ASANSHARE_R2_PROBE FAIL {} {}", phase, category(e));
        }
    }
}
