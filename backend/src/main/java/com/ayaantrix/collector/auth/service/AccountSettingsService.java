package com.ayaantrix.collector.auth.service;

import com.ayaantrix.collector.auth.dto.AccountUpdateRequests;
import com.ayaantrix.collector.auth.repository.*;
import com.ayaantrix.collector.auth.entity.TokenPurpose;
import com.ayaantrix.collector.auth.delivery.VerificationOutbox;
import com.ayaantrix.collector.common.error.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.UUID;

@Service
public class AccountSettingsService {
    private final UserAccountRepository users;
    private final AuthSessionRepository sessions;
    private final AccountTokenRepository tokens;
    private final VerificationOutbox outbox;
    private final AgencySessions authentication;
    private final PasswordEncoder passwords;
    private final Clock clock;
    public AccountSettingsService(UserAccountRepository users, AuthSessionRepository sessions,
            AccountTokenRepository tokens, VerificationOutbox outbox, AgencySessions authentication,
            PasswordEncoder passwords, Clock clock) {
        this.users=users; this.sessions=sessions; this.tokens=tokens; this.outbox=outbox;
        this.authentication=authentication; this.passwords=passwords; this.clock=clock;
    }
    @Transactional
    public void profile(Jwt jwt, AccountUpdateRequests.Profile input) {
        var user=users.findLockedById(UUID.fromString(jwt.getSubject())).orElseThrow();
        authentication.validateAccess(jwt);
        if(input.displayName()==null || input.displayName().isBlank() || input.displayName().length()>100)
            throw new ApiException(HttpStatus.BAD_REQUEST,"VALIDATION_FAILED","Enter a name of at most 100 characters.");
        user.rename(input.displayName(),clock.instant());
        users.saveAndFlush(user);
    }
    @Transactional
    public void password(Jwt jwt, AccountUpdateRequests.Password input) {
        var user=users.findLockedById(UUID.fromString(jwt.getSubject())).orElseThrow();
        authentication.validateAccess(jwt);
        if(input.newPassword()==null || input.newPassword().length()<12 || input.newPassword().length()>128
                || input.newPassword().getBytes(StandardCharsets.UTF_8).length>512)
            throw new ApiException(HttpStatus.BAD_REQUEST,"VALIDATION_FAILED","Use a password of 12–128 characters.");
        if(input.currentPassword()==null || !passwords.matches(input.currentPassword(),user.getPasswordHash()))
            throw new ApiException(HttpStatus.BAD_REQUEST,"CURRENT_PASSWORD_INVALID","Current password is incorrect.");
        var now=clock.instant();
        user.changePasswordHash(passwords.encode(input.newPassword()),now);
        users.saveAndFlush(user);
        tokens.revokeUnconsumedForUserAndPurpose(user.getId(),TokenPurpose.RESET_PASSWORD,now);
        outbox.discardUnusablePasswordResetJobs(user.getId(),now);
        sessions.revokeAll(user.getId(),now);
    }
}
