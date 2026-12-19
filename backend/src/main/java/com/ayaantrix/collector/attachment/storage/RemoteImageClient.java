package com.ayaantrix.collector.attachment.storage;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Arrays;
import java.util.List;

final class RemoteImageClient {
    private static final int MAX_INPUT = 50 * 1024 * 1024;
    private static final int MAX_OUTPUT = 32 * 1024 * 1024;
    private static final byte[] MAGIC = "ASANSHARE_IMAGE_V1\n".getBytes(StandardCharsets.US_ASCII);
    private final List<String> command;

    RemoteImageClient(String host, String key, String knownHosts) {
        this(host, key, knownHosts, 22);
    }

    RemoteImageClient(String host, String key, String knownHosts, int port) {
        command = RemoteScannerClient.command(host, key, knownHosts, "asanshare-image-v1", port);
    }

    SandboxedImageProcessor.Variants process(byte[] bytes) {
        if (bytes == null || bytes.length == 0 || bytes.length > MAX_INPUT)
            throw new IllegalStateException("IMAGE_PROCESSING_UNAVAILABLE");
        try {
            return decode(RemoteScannerClient.exchange(command, bytes, Duration.ofSeconds(120),
                    MAX_OUTPUT + 128));
        } catch (IOException | RuntimeException e) {
            throw new IllegalStateException("IMAGE_PROCESSING_UNAVAILABLE");
        }
    }

    static SandboxedImageProcessor.Variants decode(RemoteScannerClient.Reply reply) throws IOException {
        if (reply.exit() != 0 || reply.output().length > MAX_OUTPUT + 128)
            throw new IOException("Invalid image response");
        try (var in = new ByteArrayInputStream(reply.output())) {
            if (!Arrays.equals(in.readNBytes(MAGIC.length), MAGIC))
                throw new IOException("Invalid image response");
            int a = length(in), b = length(in);
            if ((long) a + b > MAX_OUTPUT || in.available() != (long) a + b)
                throw new IOException("Invalid image response size");
            byte[] working = in.readNBytes(a), thumbnail = in.readNBytes(b);
            SandboxedImageProcessor.validateOutput(working, 2560);
            SandboxedImageProcessor.validateOutput(thumbnail, 480);
            return new SandboxedImageProcessor.Variants(working, thumbnail);
        }
    }

    private static int length(InputStream in) throws IOException {
        int value = 0;
        for (int i = 0; i <= 9; i++) {
            int c = in.read();
            if (c == '\n' && i > 0 && value > 0) return value;
            if (c < '0' || c > '9' || (i == 0 && c == '0') || i == 9)
                throw new IOException("Invalid image length");
            value = value * 10 + c - '0';
            if (value > MAX_OUTPUT) throw new IOException("Invalid image length");
        }
        throw new IOException("Invalid image length");
    }
}
