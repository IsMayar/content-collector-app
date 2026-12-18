package com.ayaantrix.collector.attachment.storage;

import static org.assertj.core.api.Assertions.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

class RemoteImageClientTests {
    static byte[] frame(byte[] a, byte[] b) throws IOException {
        var out = new ByteArrayOutputStream();
        out.write(("ASANSHARE_IMAGE_V1\n" + a.length + "\n" + b.length + "\n")
                .getBytes(StandardCharsets.US_ASCII));
        out.write(a);
        out.write(b);
        return out.toByteArray();
    }

    @Test
    void exactFrameAndPngLimits() throws Exception {
        byte[] a = SandboxedImageProcessorTests.png(640, 480);
        byte[] b = SandboxedImageProcessorTests.png(480, 360);
        byte[] data = frame(a,b);
        var result = RemoteImageClient.decode(new RemoteScannerClient.Reply(0,data));
        assertThat(result.working()).isEqualTo(a);
        assertThat(result.thumbnail()).isEqualTo(b);
        for (byte[] malformed : new byte[][] {Arrays.copyOf(data,data.length-1),
                Arrays.copyOf(data,data.length+1), frame(a,a), frame(new byte[]{1}, b),
                "ASANSHARE_IMAGE_V1\n999999999\n1\n".getBytes(StandardCharsets.US_ASCII)}) {
            assertThatThrownBy(() -> RemoteImageClient.decode(new RemoteScannerClient.Reply(0,malformed)))
                    .isInstanceOf(IOException.class);
        }
        assertThatThrownBy(() -> RemoteImageClient.decode(new RemoteScannerClient.Reply(1,data)))
                .isInstanceOf(IOException.class);
    }

    @Test
    void sshModeRequiresConfigurationAndDoesNotFallBack() {
        var env = new MockEnvironment().withProperty("IMAGE_WORKER_TRANSPORT", "ssh");
        assertThatThrownBy(() -> new SandboxedImageProcessor(env)).isInstanceOf(IllegalStateException.class);
        env.withProperty("SECURITY_VPS_HOST","scanner.example.com")
                .withProperty("SECURITY_VPS_KEY_FILE","/tmp/key")
                .withProperty("SECURITY_VPS_KNOWN_HOSTS_FILE","/tmp/hosts");
        var processor = new SandboxedImageProcessor(env);
        assertThat(processor.enabled()).isTrue();
        assertThatThrownBy(() -> processor.process(new byte[0])).isInstanceOf(IllegalStateException.class);
        env.withProperty("IMAGE_PROCESSING_MODE","original-only");
        assertThatThrownBy(() -> new SandboxedImageProcessor(env)).isInstanceOf(IllegalStateException.class);
    }
}
