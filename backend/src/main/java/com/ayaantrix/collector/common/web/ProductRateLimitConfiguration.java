package com.ayaantrix.collector.common.web;

import com.ayaantrix.collector.auth.service.AccountRequestLimiter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** Product-route backstop after Spring Security; edge limits are still needed for volumetric attacks. */
@Configuration(proxyBeanMethods = false)
public class ProductRateLimitConfiguration implements WebMvcConfigurer {
    private final ObjectProvider<AccountRequestLimiter> limits;
    private final int authenticatedLimit, publicLimit;

    public ProductRateLimitConfiguration(ObjectProvider<AccountRequestLimiter> limits,
            @Value("${collector.abuse.authenticated-api-per-minute:1200}") int authenticatedLimit,
            @Value("${collector.abuse.public-project-api-per-minute:600}") int publicLimit) {
        if (authenticatedLimit < 1 || publicLimit < 1 || authenticatedLimit >= 1000000 || publicLimit >= 1000000)
            throw new IllegalStateException("Invalid product API rate configuration.");
        this.limits = limits;
        this.authenticatedLimit = authenticatedLimit;
        this.publicLimit = publicLimit;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(new HandlerInterceptor() {
            @Override
            public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
                if ("OPTIONS".equals(request.getMethod())) return true;
                // Full application has the durable limiter. MVC-only test slices may omit it.
                var limiter = limits.getIfAvailable();
                if (limiter == null) return true;
                var authentication = SecurityContextHolder.getContext().getAuthentication();
                if (authentication instanceof JwtAuthenticationToken jwt && jwt.isAuthenticated())
                    limiter.check("PRODUCT_ACTOR", jwt.getToken().getSubject(), authenticatedLimit);
                else
                    limiter.check("PRODUCT_PUBLIC_IP", request.getRemoteAddr(), publicLimit);
                return true;
            }
        }).addPathPatterns("/api/v1/workspaces", "/api/v1/workspaces/**",
                "/api/v1/me", "/api/v1/me/**", "/api/v1/client/projects/**",
                "/api/v1/team-invitations/**");
    }
}
