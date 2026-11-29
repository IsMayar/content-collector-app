package com.ayaantrix.collector.branding;

import com.ayaantrix.collector.attachment.storage.SandboxedImageProcessor;
import com.ayaantrix.collector.common.error.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import java.io.IOException;
import java.io.InputStream;
import java.util.concurrent.Semaphore;

@Component
public class BrandImageNormalizer {
    static final int MAX_UPLOAD = 1_000_000;
    static final int MAX_PNG = 1_500_000;
    private final SandboxedImageProcessor processor;
    private final Semaphore slots = new Semaphore(2);

    public BrandImageNormalizer(SandboxedImageProcessor processor) {
        this.processor = processor;
    }

    public byte[] normalize(InputStream input) throws IOException {
        if (!slots.tryAcquire())
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "IMAGE_BUSY", "Image processing is busy. Try again shortly.");
        try {
            byte[] bytes = input.readNBytes(MAX_UPLOAD + 1);
            if (bytes.length > MAX_UPLOAD)
                throw new ApiException(org.springframework.http.HttpStatusCode.valueOf(413), "IMAGE_TOO_LARGE", "Choose an image under 1 MB.");
            if (!png(bytes) && !jpeg(bytes)) throw invalid();
            if (!processor.enabled())
                throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "IMAGE_UNAVAILABLE", "Image uploads are temporarily unavailable.");
            final byte[] thumbnail;
            try {
                thumbnail = processor.process(bytes).thumbnail();
            } catch (IllegalStateException e) {
                throw invalid();
            }
            if (thumbnail.length > MAX_PNG || !png(thumbnail)) throw invalid();
            return thumbnail;
        } finally {
            slots.release();
        }
    }

    private static boolean png(byte[] b) {
        return b.length >= 8 && b[0] == (byte) 0x89 && b[1] == 80 && b[2] == 78
                && b[3] == 71 && b[4] == 13 && b[5] == 10 && b[6] == 26 && b[7] == 10;
    }

    private static boolean jpeg(byte[] b) {
        return b.length >= 3 && b[0] == (byte) 0xff && b[1] == (byte) 0xd8 && b[2] == (byte) 0xff;
    }

    private static ApiException invalid() {
        return new ApiException(HttpStatus.BAD_REQUEST, "INVALID_IMAGE", "Choose a valid JPG or PNG image.");
    }
}
