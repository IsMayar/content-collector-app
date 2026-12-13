package com.ayaantrix.collector.common.web;

import jakarta.servlet.http.HttpServletRequest;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Collections;
import java.util.concurrent.atomic.AtomicBoolean;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import static org.junit.jupiter.api.Assertions.*;

class AuthenticatedIngressFilterTests {
    private static final String TOKEN = Base64.getEncoder().encodeToString(new byte[32]);

    private MockEnvironment configured() {
        return new MockEnvironment()
                .withProperty("collector.delivery.app-base-url", "https://staging.asanshare.com")
                .withProperty("server.forward-headers-strategy", "none")
                .withProperty("PRODUCTION_INGRESS_TOKEN", TOKEN);
    }

    private MockHttpServletRequest request(String method, String path) {
        var request = new MockHttpServletRequest(method, path);
        request.setServerName("staging.asanshare.com");
        request.setScheme("http");
        request.setRemoteAddr("10.1.2.3");
        return request;
    }

    @Test void authenticatedEdgeEstablishesCanonicalOriginAndPreservesRawBody() throws Exception {
        var request = request("POST", "/api/v1/webhooks/email");
        request.addHeader("X-AsanShare-Edge-Token", TOKEN);
        request.addHeader("X-AsanShare-Edge-Client-IP", "2001:db8::1");
        request.addHeader("X-Forwarded-For", "192.0.2.1");
        request.addHeader("CF-Connecting-IP", "192.0.2.2");
        request.addHeader("X-Forwarded-Host", "untrusted.example.com");
        request.addHeader("Authorization", "Bearer synthetic");
        request.addHeader("svix-id", "synthetic");
        byte[] body = "{\"test\": true}".getBytes(StandardCharsets.UTF_8);
        request.setContent(body);
        var response = new MockHttpServletResponse();
        AtomicBoolean invoked = new AtomicBoolean();
        new AuthenticatedIngressFilter(configured()).doFilter(request, response, (r, s) -> {
            invoked.set(true);
            var req = (HttpServletRequest) r;
            assertTrue(req.isSecure());
            assertEquals("https", req.getScheme());
            assertEquals(443, req.getServerPort());
            assertEquals("https://staging.asanshare.com/api/v1/webhooks/email", req.getRequestURL().toString());
            assertEquals("2001:db8:0:0:0:0:0:1", req.getRemoteAddr());
            assertNull(req.getHeader("X-AsanShare-Edge-Token"));
            assertNull(req.getHeader("CF-Connecting-IP"));
            assertNull(req.getHeader("X-Forwarded-For"));
            assertFalse(Collections.list(req.getHeaderNames()).contains("X-AsanShare-Edge-Token"));
            assertEquals("Bearer synthetic", req.getHeader("Authorization"));
            assertEquals("synthetic", req.getHeader("svix-id"));
            assertArrayEquals(body, req.getInputStream().readAllBytes());
        });
        assertTrue(invoked.get());
    }

    @Test void rejectsUntrustedDirectAndMalformedRequests() throws Exception {
        var filter = new AuthenticatedIngressFilter(configured());
        for (int i = 0; i < 6; i++) {
            var request = request("GET", i == 5 ? "/actuator/env" : "/api/v1/auth/csrf");
            request.addHeader("X-Forwarded-Proto", "https");
            if (i != 0) request.addHeader("X-AsanShare-Edge-Token", i == 1 ? "wrong" : TOKEN);
            request.addHeader("X-AsanShare-Edge-Client-IP", i == 2 ? "example.com" : "192.0.2.1");
            if (i == 3) request.addHeader("X-AsanShare-Edge-Client-IP", "192.0.2.2");
            if (i == 4) request.setServerName("untrusted.example.com");
            var response = new MockHttpServletResponse();
            filter.doFilter(request, response, (r, s) -> fail("Untrusted request reached application"));
            assertEquals(403, response.getStatus());
            assertEquals("no-store", response.getHeader("Cache-Control"));
        }
    }

    @Test void privateHealthCheckRemainsAvailable() throws Exception {
        AtomicBoolean invoked = new AtomicBoolean();
        new AuthenticatedIngressFilter(configured()).doFilter(request("GET", "/actuator/health"),
                new MockHttpServletResponse(), (r, s) -> invoked.set(true));
        assertTrue(invoked.get());
    }

    @Test void rejectsUnsafeConfigurationWithoutEchoingToken() {
        var env = configured().withProperty("server.forward-headers-strategy", "native");
        assertThrows(IllegalStateException.class, () -> new AuthenticatedIngressFilter(env));
        var bad = configured().withProperty("PRODUCTION_INGRESS_TOKEN", "bad-secret-fixture");
        var error = assertThrows(IllegalStateException.class, () -> new AuthenticatedIngressFilter(bad));
        assertFalse(error.getMessage().contains("bad-secret-fixture"));
    }
}
