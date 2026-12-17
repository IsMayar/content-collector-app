package com.ayaantrix.collector.common.web;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.InetAddress;
import java.net.URI;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.Collections;
import java.util.Enumeration;
import java.util.List;
import java.util.Locale;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Opt-in private ingress authentication. Do not activate until the Worker,
 * private transport and edge client attribution have passed hosted acceptance.
 * No application authorization or CSRF exemption is granted by this filter.
 */
@Component
@Profile({"production", "staging"})
@ConditionalOnProperty(name = "PRODUCTION_AUTHENTICATED_INGRESS_ENABLED", havingValue = "true")
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class AuthenticatedIngressFilter extends OncePerRequestFilter {
    private static final String TOKEN = "X-AsanShare-Edge-Token";
    private static final String CLIENT_IP = "X-AsanShare-Edge-Client-IP";
    private final byte[] expectedToken;
    private final String host;

    public AuthenticatedIngressFilter(Environment env) {
        try {
            URI origin = URI.create(env.getRequiredProperty("collector.delivery.app-base-url"));
            if (!"https".equals(origin.getScheme()) || origin.getHost() == null
                    || origin.getUserInfo() != null || origin.getQuery() != null
                    || origin.getFragment() != null
                    || !(origin.getPath().isEmpty() || "/".equals(origin.getPath()))
                    || (origin.getPort() != -1 && origin.getPort() != 443)
                    || !"none".equals(env.getProperty("server.forward-headers-strategy"))
                    || !env.getProperty("server.tomcat.remoteip.remote-ip-header", "").isBlank()
                    || !env.getProperty("server.tomcat.remoteip.protocol-header", "").isBlank()
                    || !env.getProperty("server.tomcat.remoteip.host-header", "").isBlank()
                    || !env.getProperty("server.tomcat.remoteip.port-header", "").isBlank())
                throw new IllegalArgumentException();
            host = origin.getHost();
            expectedToken = decodeToken(env.getRequiredProperty("PRODUCTION_INGRESS_TOKEN"));
            if (expectedToken == null) throw new IllegalArgumentException();
        } catch (RuntimeException invalid) {
            throw new IllegalStateException("Invalid authenticated ingress configuration.");
        }
    }

    private static byte[] decodeToken(String value) {
        if (value == null || !value.matches("[A-Za-z0-9+/]{43}=")) return null;
        try {
            byte[] bytes = Base64.getDecoder().decode(value);
            return bytes.length == 32 && Base64.getEncoder().encodeToString(bytes).equals(value)
                    ? bytes : null;
        } catch (IllegalArgumentException invalid) {
            return null;
        }
    }

    private static String singleHeader(HttpServletRequest request, String name) {
        Enumeration<String> values = request.getHeaders(name);
        if (values == null || !values.hasMoreElements()) return null;
        String value = values.nextElement();
        return values.hasMoreElements() ? null : value;
    }

    // Accept literals only; do not perform DNS resolution of attacker-controlled names.
    static String normalizeIp(String value) {
        if (value == null || value.length() > 45) return null;
        try {
            if (value.contains(":")) {
                if (!value.matches("[0-9A-Fa-f:.]+")) return null;
                return InetAddress.getByName(value).getHostAddress();
            }
            String[] parts = value.split("\\.", -1);
            if (parts.length != 4) return null;
            for (String part : parts)
                if (!part.matches("0|[1-9][0-9]{0,2}") || Integer.parseInt(part) > 255)
                    return null;
            return value;
        } catch (Exception invalid) {
            return null;
        }
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
            FilterChain chain) throws ServletException, IOException {
        // The platform's private health check does not carry user requests.
        if ("GET".equals(request.getMethod()) && "/actuator/health".equals(request.getRequestURI())
                && request.getQueryString() == null) {
            chain.doFilter(request, response);
            return;
        }
        byte[] token = decodeToken(singleHeader(request, TOKEN));
        String client = normalizeIp(singleHeader(request, CLIENT_IP));
        if (!request.getRequestURI().startsWith("/api/v1/") || !host.equals(request.getServerName())
                || token == null || !MessageDigest.isEqual(expectedToken, token) || client == null) {
            response.setStatus(403);
            response.setContentType("application/json");
            response.setHeader("Cache-Control", "no-store");
            response.setHeader("X-Content-Type-Options", "nosniff");
            response.getWriter().write("{\"error\":\"INGRESS_DENIED\"}");
            return;
        }
        chain.doFilter(new TrustedRequest(request, host, client), response);
    }

    private static final class TrustedRequest extends HttpServletRequestWrapper {
        private final String host, client;
        TrustedRequest(HttpServletRequest request, String host, String client) {
            super(request);
            this.host = host;
            this.client = client;
        }

        @Override public boolean isSecure() { return true; }
        @Override public String getScheme() { return "https"; }
        @Override public String getServerName() { return host; }
        @Override public int getServerPort() { return 443; }
        @Override public String getRemoteAddr() { return client; }
        @Override public String getRemoteHost() { return client; }
        @Override public StringBuffer getRequestURL() {
            return new StringBuffer("https://" + host + getRequestURI());
        }

        private static boolean hidden(String name) {
            String lower = name.toLowerCase(Locale.ROOT);
            return lower.startsWith("x-asanshare-edge-") || lower.startsWith("x-forwarded-")
                    || lower.startsWith("cf-") || List.of("forwarded", "x-real-ip", "true-client-ip").contains(lower);
        }
        @Override public String getHeader(String name) {
            if (hidden(name)) return null;
            return "host".equalsIgnoreCase(name) ? host : super.getHeader(name);
        }
        @Override public Enumeration<String> getHeaders(String name) {
            if (hidden(name)) return Collections.emptyEnumeration();
            return "host".equalsIgnoreCase(name) ? Collections.enumeration(List.of(host)) : super.getHeaders(name);
        }
        @Override public Enumeration<String> getHeaderNames() {
            Enumeration<String> names = super.getHeaderNames();
            if (names == null) return Collections.emptyEnumeration();
            return Collections.enumeration(Collections.list(names).stream().filter(n -> !hidden(n)).toList());
        }
    }
}
