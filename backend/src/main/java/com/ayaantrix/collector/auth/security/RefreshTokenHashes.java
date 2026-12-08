package com.ayaantrix.collector.auth.security;

import com.ayaantrix.collector.common.error.ApiException;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

@Component
public class RefreshTokenHashes {
    private final byte[] pepper;
    private final List<byte[]> previous;
    private final SecureAccountTokens tokens;
    public RefreshTokenHashes(SecureAccountTokens tokens, String encoded) { this(tokens, encoded, ""); }
    @org.springframework.beans.factory.annotation.Autowired
    public RefreshTokenHashes(SecureAccountTokens tokens,@Value("${collector.auth.token-hash-pepper:}") String encoded,
            @Value("${collector.auth.previous-token-hash-peppers:}") String older){
        this.tokens=tokens;
        try{pepper=encoded.isBlank()?null:Base64.getDecoder().decode(encoded);
            if(pepper!=null && pepper.length!=32)throw new IllegalArgumentException();
            var keys = new ArrayList<byte[]>();
            if (!older.isBlank()) {
                String[] entries = older.split(",", -1);
                if (pepper == null || entries.length > 3) throw new IllegalArgumentException();
                for (String entry : entries) {
                    byte[] old = Base64.getDecoder().decode(entry);
                    if (old.length != 32 || java.security.MessageDigest.isEqual(pepper, old)
                            || keys.stream().anyMatch(k -> java.security.MessageDigest.isEqual(k, old)))
                        throw new IllegalArgumentException();
                    keys.add(old);
                }
            }
            previous = List.copyOf(keys);
        }catch(IllegalArgumentException invalid){throw new IllegalStateException("Invalid refresh token hashing configuration.");}
    }
    public void requireConfigured(){if(pepper==null)throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,"AUTH_UNAVAILABLE","Account sign-in is temporarily unavailable.");}
    public String digest(String raw){
        requireConfigured();tokens.digest(raw); // Reuse the existing strict 256-bit capability format validation.
        return digestWith(raw, pepper);
    }
    /** Lookup only: new tokens always use the active pepper; old digests remain replay-detectable. */
    public List<String> lookupDigests(String raw) {
        var result = new ArrayList<String>();
        result.add(digest(raw));
        for (byte[] old : previous) result.add(digestWith(raw, old));
        return List.copyOf(result);
    }
    private String digestWith(String raw, byte[] key) {
        try{var mac=Mac.getInstance("HmacSHA256");mac.init(new SecretKeySpec(key,"HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(raw.getBytes(StandardCharsets.UTF_8)));
        }catch(java.security.GeneralSecurityException error){throw new IllegalStateException("Refresh token hashing is unavailable.");}
    }
}
