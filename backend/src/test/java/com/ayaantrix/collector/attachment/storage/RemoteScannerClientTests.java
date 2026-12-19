package com.ayaantrix.collector.attachment.storage;

import static org.assertj.core.api.Assertions.*;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

class RemoteScannerClientTests {
    private static RemoteScannerClient.Reply reply(int exit, String text) {
        return new RemoteScannerClient.Reply(exit, text.getBytes(StandardCharsets.US_ASCII));
    }

    @Test
    void acceptsOnlyExactVerdictAndExitStatus() {
        assertThatCode(() -> RemoteScannerClient.verifyVerdict(reply(0, "CLEAN\n"))).doesNotThrowAnyException();
        assertThatThrownBy(() -> RemoteScannerClient.verifyVerdict(reply(1, "INFECTED\n")))
                .isInstanceOf(ClamAvScanner.Infected.class);
        for (var result : List.of(reply(0, "CLEAN"), reply(0, "CLEAN\nextra"),
                reply(1, "CLEAN\n"), reply(0, "INFECTED\n"), reply(255, ""), reply(2, "CLEAN\n")))
            assertThatThrownBy(() -> RemoteScannerClient.verifyVerdict(result))
                    .isInstanceOf(ClamAvScanner.ScanUnavailable.class);
    }

    @Test
    void pinsHostIdentityAndDisablesAgentAndForwarding() {
        var args = RemoteScannerClient.command("scanner.example.com", "/tmp/key", "/tmp/hosts");
        assertThat(args).contains("StrictHostKeyChecking=yes", "HostKeyAlgorithms=ssh-ed25519",
                "GlobalKnownHostsFile=/dev/null", "UserKnownHostsFile=/tmp/hosts",
                "IdentityAgent=none", "BatchMode=yes", "ClearAllForwardings=yes");
        assertThat(args).endsWith("--", "asanshare-transport@scanner.example.com", "asanshare-scan-v1");
        assertThatThrownBy(() -> RemoteScannerClient.command("-oProxyCommand=x", "/tmp/key", "/tmp/hosts"))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> RemoteScannerClient.command("scanner.example.com", "/tmp/key", "/tmp/hosts other"))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void supportsExplicitPortWithPinnedHostAndRejectsInvalidPorts() {
        var args = RemoteScannerClient.command("scanner.example.com", "/tmp/key", "/tmp/hosts",
                "asanshare-image-v1", 2222);
        assertThat(args).containsSubsequence("-p", "2222")
                .contains("StrictHostKeyChecking=yes", "UserKnownHostsFile=/tmp/hosts")
                .endsWith("--", "asanshare-transport@scanner.example.com", "asanshare-image-v1");
        assertThat(RemoteScannerClient.command("scanner.example.com", "/tmp/key", "/tmp/hosts"))
                .containsSubsequence("-p", "22");
        for (int port : new int[]{-1, 0, 65536})
            assertThatThrownBy(() -> RemoteScannerClient.command("scanner.example.com", "/tmp/key",
                    "/tmp/hosts", "asanshare-scan-v1", port))
                    .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void missingSshConfigurationAndUnknownModeFailClosed() {
        assertThatThrownBy(() -> new ClamAvScanner(new MockEnvironment().withProperty("CLAMAV_TRANSPORT", "ssh")))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> new ClamAvScanner(new MockEnvironment().withProperty("CLAMAV_TRANSPORT", "unknown")))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void exchangesBytesAndEnforcesOutputAndTimeLimits() {
        assumeTrue(Files.isExecutable(Path.of("/bin/sh")));
        var bytes = "abc".getBytes(StandardCharsets.US_ASCII);
        var response = RemoteScannerClient.exchange(
                List.of("/bin/sh", "-c", "test \"$(cat)\" = abc && printf 'CLEAN\\n'"),
                bytes, Duration.ofSeconds(5));
        assertThatCode(() -> RemoteScannerClient.verifyVerdict(response)).doesNotThrowAnyException();
        assertThatThrownBy(() -> RemoteScannerClient.exchange(
                List.of("/bin/sh", "-c", "cat >/dev/null; printf '%070d' 0"), bytes, Duration.ofSeconds(5)))
                .isInstanceOf(ClamAvScanner.ScanUnavailable.class);
        assertThatThrownBy(() -> RemoteScannerClient.exchange(
                List.of("/bin/sh", "-c", "exec sleep 30"), bytes, Duration.ofMillis(200)))
                .isInstanceOf(ClamAvScanner.ScanUnavailable.class);
    }
}
