package com.ayaantrix.collector.auth.security;

import org.junit.jupiter.api.Test;
import java.util.Base64;
import static org.assertj.core.api.Assertions.*;

class RefreshTokenHashesTests {
    @Test void rotationRetainsOldLookupButUsesActiveDigestForNewTokens() {
        var random = new java.security.SecureRandom();
        byte[] a = new byte[32], b = new byte[32];
        random.nextBytes(a); random.nextBytes(b);
        String old = Base64.getEncoder().encodeToString(a);
        String active = Base64.getEncoder().encodeToString(b);
        var tokens = new SecureAccountTokens();
        String raw = tokens.generate();
        var first = new RefreshTokenHashes(tokens, old);
        var rotated = new RefreshTokenHashes(tokens, active, old);
        assertThat(rotated.lookupDigests(raw)).containsExactly(rotated.digest(raw), first.digest(raw));
        assertThat(rotated.digest(raw)).isNotEqualTo(first.digest(raw));
        assertThat(new RefreshTokenHashes(tokens, active).lookupDigests(raw)).containsExactly(rotated.digest(raw));
        assertThatThrownBy(() -> new RefreshTokenHashes(tokens, active, active))
                .hasMessage("Invalid refresh token hashing configuration.");
        assertThatThrownBy(() -> rotated.lookupDigests("invalid")).isInstanceOf(IllegalArgumentException.class);
    }
}
