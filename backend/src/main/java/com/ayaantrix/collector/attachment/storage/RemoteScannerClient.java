package com.ayaantrix.collector.attachment.storage;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.*;

/** Opt-in SSH scanner client. No shell, agent, interactive authentication, or host-key fallback. */
final class RemoteScannerClient {
    private static final int MAX_BYTES = 100 * 1024 * 1024;
    private final List<String> command;

    RemoteScannerClient(String host, String key, String knownHosts) {
        this(host, key, knownHosts, 22);
    }

    RemoteScannerClient(String host, String key, String knownHosts, int port) {
        command = command(host, key, knownHosts, "asanshare-scan-v1", port);
    }

    static List<String> command(String host, String key, String knownHosts) {
        return command(host, key, knownHosts, "asanshare-scan-v1");
    }

    static List<String> command(String host, String key, String knownHosts, String operation) {
        return command(host, key, knownHosts, operation, 22);
    }

    static List<String> command(String host, String key, String knownHosts, String operation, int port) {
        if (port < 1 || port > 65535) throw new IllegalStateException("Invalid remote SSH port");
        if (!List.of("asanshare-scan-v1", "asanshare-image-v1").contains(operation))
            throw new IllegalStateException("Invalid remote operation");
        if (!host.matches("[a-zA-Z0-9][a-zA-Z0-9.-]{0,252}")
                || !safePath(key) || !safePath(knownHosts))
            throw new IllegalStateException("Invalid remote scanner configuration");
        return List.of("/usr/bin/ssh", "-F", "/dev/null", "-T", "-p", Integer.toString(port),
                "-o", "BatchMode=yes", "-o", "IdentitiesOnly=yes",
                "-o", "IdentityAgent=none", "-o", "PreferredAuthentications=publickey",
                "-o", "StrictHostKeyChecking=yes", "-o", "UpdateHostKeys=no",
                "-o", "HostKeyAlgorithms=ssh-ed25519",
                "-o", "GlobalKnownHostsFile=/dev/null", "-o", "UserKnownHostsFile=" + knownHosts,
                "-o", "ClearAllForwardings=yes", "-o", "ControlMaster=no",
                "-o", "ConnectTimeout=10", "-o", "ConnectionAttempts=1",
                "-o", "ServerAliveInterval=10", "-o", "ServerAliveCountMax=2",
                "-i", key, "--", "asanshare-transport@" + host, operation);
    }

    private static boolean safePath(String path) {
        return path.matches("/[a-zA-Z0-9_./-]+") && !path.contains("..");
    }

    void verify(byte[] bytes) {
        if (bytes == null || bytes.length == 0 || bytes.length > MAX_BYTES)
            throw new ClamAvScanner.ScanUnavailable();
        verifyVerdict(exchange(command, bytes, Duration.ofSeconds(120)));
    }

    record Reply(int exit, byte[] output) {}

    static void verifyVerdict(Reply reply) {
        String output = new String(reply.output(), StandardCharsets.US_ASCII);
        if (reply.exit() == 0 && output.equals("CLEAN\n")) return;
        if (reply.exit() == 1 && output.equals("INFECTED\n"))
            throw new ClamAvScanner.Infected();
        throw new ClamAvScanner.ScanUnavailable();
    }

    static Reply exchange(List<String> command, byte[] bytes, Duration timeout) {
        return exchange(command, bytes, timeout, 64);
    }

    static Reply exchange(List<String> command, byte[] bytes, Duration timeout, int maxOutput) {
        long deadline = System.nanoTime() + timeout.toNanos();
        Process process = null;
        var executor = Executors.newVirtualThreadPerTaskExecutor();
        Future<Void> sender = null;
        Future<byte[]> receiver = null;
        try {
            process = new ProcessBuilder(command)
                    .redirectError(ProcessBuilder.Redirect.DISCARD)
                    .start();
            Process child = process;
            sender = executor.submit(() -> {
                try (var stream = child.getOutputStream()) {
                    stream.write(bytes);
                    stream.flush();
                }
                return null;
            });
            receiver = executor.submit(() -> {
                try (var stream = child.getInputStream()) {
                    byte[] reply = stream.readNBytes(maxOutput + 1);
                    if (reply.length > maxOutput) throw new IOException("Oversized scanner reply");
                    return reply;
                }
            });
            // A clean reply is never accepted unless the entire request was written and
            // the child exited successfully within the same absolute deadline.
            sender.get(remaining(deadline), TimeUnit.NANOSECONDS);
            byte[] reply = receiver.get(remaining(deadline), TimeUnit.NANOSECONDS);
            if (!process.waitFor(remaining(deadline), TimeUnit.NANOSECONDS))
                throw new TimeoutException();
            return new Reply(process.exitValue(), reply);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ClamAvScanner.ScanUnavailable();
        } catch (IOException | ExecutionException | TimeoutException e) {
            throw new ClamAvScanner.ScanUnavailable();
        } finally {
            if (process != null && process.isAlive()) process.destroyForcibly();
            if (sender != null) sender.cancel(true);
            if (receiver != null) receiver.cancel(true);
            executor.shutdownNow();
        }
    }

    private static long remaining(long deadline) throws TimeoutException {
        long left = deadline - System.nanoTime();
        if (left <= 0) throw new TimeoutException();
        return left;
    }
}
