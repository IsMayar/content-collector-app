package com.ayaantrix.collector.auth.controller;

import com.ayaantrix.collector.auth.dto.*;
import com.ayaantrix.collector.auth.security.RefreshCookies;
import com.ayaantrix.collector.auth.service.*;
import jakarta.servlet.http.*;
import jakarta.validation.Valid;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping(value="/api/v1/me",produces=MediaType.APPLICATION_JSON_VALUE)
public class AccountSettingsController {
    private final AccountSettingsService settings;
    private final AccountRequestLimiter limits;
    private final RefreshCookies cookies;
    private final CsrfTokenRepository csrf;
    public AccountSettingsController(AccountSettingsService settings, AccountRequestLimiter limits,
            RefreshCookies cookies, CsrfTokenRepository csrf) {
        this.settings=settings;this.limits=limits;this.cookies=cookies;this.csrf=csrf;
    }
    @PatchMapping(value="/profile",consumes=MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<Void> profile(@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody AccountUpdateRequests.Profile body) {
        settings.profile(jwt,body);
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }
    @PostMapping(value="/password",consumes=MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<AccountResponses.Message> password(@AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody AccountUpdateRequests.Password body,HttpServletRequest request,HttpServletResponse response) {
        limits.check("PASSWORD_CHANGE",jwt.getSubject(),5);
        settings.password(jwt,body);
        cookies.clear(response);
        csrf.saveToken(null,request,response);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new AccountResponses.Message("Password updated. Sign in again on all devices."));
    }
}
