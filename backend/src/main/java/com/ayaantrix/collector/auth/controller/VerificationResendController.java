package com.ayaantrix.collector.auth.controller;

import com.ayaantrix.collector.auth.dto.*;
import com.ayaantrix.collector.auth.security.EmailAddresses;
import com.ayaantrix.collector.auth.service.*;
import com.ayaantrix.collector.common.web.RequestTrace;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

@RestController
public class VerificationResendController {
    private final VerificationResendService service;
    private final AccountRequestLimiter limits;
    private final RequestTrace trace;
    public VerificationResendController(VerificationResendService service,AccountRequestLimiter limits,RequestTrace trace) {
        this.service=service;this.limits=limits;this.trace=trace;
    }
    @PostMapping(value="/api/v1/auth/resend-verification",consumes=MediaType.APPLICATION_JSON_VALUE,produces=MediaType.APPLICATION_JSON_VALUE)
    ResponseEntity<AccountResponses.Message> resend(@Valid @RequestBody RecoveryRequest body,HttpServletRequest request) {
        limits.check("VERIFY_RESEND",request.getRemoteAddr(),5);
        limits.check("VERIFY_RESEND_TARGET",EmailAddresses.normalize(body.email()),2);
        service.request(body.email(),trace.getTraceId(request));
        return ResponseEntity.accepted().cacheControl(CacheControl.noStore())
                .body(new AccountResponses.Message("If verification is needed, a fresh link will be queued. Check your inbox."));
    }
}
