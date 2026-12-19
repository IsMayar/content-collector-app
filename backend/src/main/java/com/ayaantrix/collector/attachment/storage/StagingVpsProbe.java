package com.ayaantrix.collector.attachment.storage;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import javax.imageio.ImageIO;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.annotation.Profile;
import org.springframework.context.event.EventListener;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

/** Explicitly enabled, startup-only synthetic check; no routes, storage or customer input. */
@Component
@Profile("staging & !production & !dev & !test")
@ConditionalOnProperty(name = "asanshare.staging.vps-probe", havingValue = "true")
final class StagingVpsProbe {
    private static final Logger LOG = LoggerFactory.getLogger(StagingVpsProbe.class);
    private final Environment env;
    private final ClamAvScanner scanner;
    private final SandboxedImageProcessor image;

    StagingVpsProbe(Environment env, ClamAvScanner scanner, SandboxedImageProcessor image) {
        this.env = env;
        this.scanner = scanner;
        this.image = image;
    }

    static boolean permitted(Environment env) {
        return Arrays.equals(env.getActiveProfiles(), new String[]{"staging"})
                && "ssh".equals(env.getProperty("CLAMAV_TRANSPORT"))
                && "ssh".equals(env.getProperty("IMAGE_WORKER_TRANSPORT"))
                && "sandboxed".equals(env.getProperty("IMAGE_PROCESSING_MODE", "sandboxed"))
                && !env.getProperty("collector.storage.enabled", Boolean.class, false)
                && !env.getProperty("collector.storage.worker-enabled", Boolean.class, false);
    }

    @EventListener(ApplicationReadyEvent.class)
    void run() {
        if (!permitted(env)) {
            LOG.warn("ASANSHARE_VPS_PROBE BLOCKED configuration");
            return;
        }
        String phase = "clean";
        try {
            // Capture only a bounded exit/verdict from the same strict transport, not raw SSH output.
            var reply = RemoteScannerClient.exchange(RemoteScannerClient.command(
                    env.getRequiredProperty("SECURITY_VPS_HOST"),
                    env.getRequiredProperty("SECURITY_VPS_KEY_FILE"),
                    env.getRequiredProperty("SECURITY_VPS_KNOWN_HOSTS_FILE"),
                    "asanshare-scan-v1", env.getProperty("SECURITY_VPS_PORT", Integer.class, 22)),
                    "AsanShare synthetic staging fixture".getBytes(StandardCharsets.US_ASCII),
                    java.time.Duration.ofSeconds(120));
            String verdict = switch (new String(reply.output(), StandardCharsets.US_ASCII)) {
                case "CLEAN\n" -> "clean";
                case "INFECTED\n" -> "infected";
                case "UNAVAILABLE\n" -> "unavailable";
                case "ACCESS_DENIED\n" -> "denied";
                case "" -> "empty";
                default -> "unexpected";
            };
            LOG.info("ASANSHARE_VPS_PROBE transport exit={} verdict={}", reply.exit(), verdict);
            RemoteScannerClient.verifyVerdict(reply);
            LOG.info("ASANSHARE_VPS_PROBE PASS clean");
            phase = "eicar";
            // Standard harmless antivirus test signature, kept in memory only.
            byte[] fixture = ("X5O!P%@AP[4" + "\\PZX54(P^)7CC)7}$" + "EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*")
                    .getBytes(StandardCharsets.US_ASCII);
            boolean rejected = false;
            try {
                scanner.verify(fixture);
            } catch (ClamAvScanner.Infected expected) {
                rejected = true;
            }
            if (!rejected) throw new IllegalStateException("Expected infected verdict");
            LOG.info("ASANSHARE_VPS_PROBE PASS eicar");
            phase = "image";
            var png = new ByteArrayOutputStream();
            if (!ImageIO.write(new BufferedImage(640, 480, BufferedImage.TYPE_INT_RGB), "png", png))
                throw new IllegalStateException("PNG writer unavailable");
            byte[] source = png.toByteArray();
            scanner.verify(source);
            var variants = image.process(source);
            requireDimensions(variants.working(), 640, 480);
            requireDimensions(variants.thumbnail(), 480, 360);
            LOG.info("ASANSHARE_VPS_PROBE PASS image");
            LOG.info("ASANSHARE_VPS_PROBE COMPLETE");
        } catch (Exception failure) {
            // Fixed phase only. Never emit exception text, configuration, payload or credentials.
            LOG.error("ASANSHARE_VPS_PROBE FAIL {}", phase);
        }
    }

    static void requireDimensions(byte[] bytes, int width, int height) throws java.io.IOException {
        SandboxedImageProcessor.validateOutput(bytes, Math.max(width, height));
        var buffer = ByteBuffer.wrap(bytes);
        if (buffer.getInt(16) != width || buffer.getInt(20) != height)
            throw new java.io.IOException("Unexpected synthetic dimensions");
    }
}
