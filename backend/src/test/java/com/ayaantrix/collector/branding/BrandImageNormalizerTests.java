package com.ayaantrix.collector.branding;

import com.ayaantrix.collector.attachment.storage.SandboxedImageProcessor;
import com.ayaantrix.collector.common.error.ApiException;
import org.junit.jupiter.api.Test;
import java.io.ByteArrayInputStream;
import java.util.Base64;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class BrandImageNormalizerTests {
    private final SandboxedImageProcessor worker = mock(SandboxedImageProcessor.class);
    private final BrandImageNormalizer normalizer = new BrandImageNormalizer(worker);
    private final byte[] png = Base64.getDecoder().decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5xkAAAAASUVORK5CYII=");

    @Test void rejectsNonImagesAndOversizedInputBeforeCallingWorker() {
        assertThatThrownBy(() -> normalizer.normalize(new ByteArrayInputStream("<svg/>".getBytes())))
                .isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> normalizer.normalize(new ByteArrayInputStream(new byte[1_000_001])))
                .isInstanceOf(ApiException.class);
        verifyNoInteractions(worker);
    }

    @Test void persistsOnlyWorkerThumbnailAndFailsClosedWithoutWorker() throws Exception {
        assertThatThrownBy(() -> normalizer.normalize(new ByteArrayInputStream(png)))
                .isInstanceOf(ApiException.class);
        when(worker.enabled()).thenReturn(true);
        when(worker.process(any(byte[].class))).thenReturn(new SandboxedImageProcessor.Variants(new byte[0], png));
        assertThat(normalizer.normalize(new ByteArrayInputStream(png))).isEqualTo(png);
    }
}
