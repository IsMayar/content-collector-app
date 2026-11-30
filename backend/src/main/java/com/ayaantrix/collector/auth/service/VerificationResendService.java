package com.ayaantrix.collector.auth.service;

import com.ayaantrix.collector.auth.delivery.*;
import com.ayaantrix.collector.auth.entity.*;
import com.ayaantrix.collector.auth.repository.*;
import com.ayaantrix.collector.auth.security.*;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import java.time.Clock;

@Service
public class VerificationResendService {
    private final UserAccountRepository users;
    private final AccountTokenRepository tokens;
    private final SecureAccountTokens secrets;
    private final VerificationOutbox outbox;
    private final TokenDeliveryCipher cipher;
    private final PasswordEncoder passwords;
    private final Clock clock;
    private final TransactionTemplate transactions;
    public VerificationResendService(UserAccountRepository users,AccountTokenRepository tokens,
            SecureAccountTokens secrets,VerificationOutbox outbox,TokenDeliveryCipher cipher,
            PasswordEncoder passwords,Clock clock,PlatformTransactionManager manager) {
        this.users=users;this.tokens=tokens;this.secrets=secrets;this.outbox=outbox;this.cipher=cipher;
        this.passwords=passwords;this.clock=clock;this.transactions=new TransactionTemplate(manager);
    }
    public void request(String suppliedEmail,String traceId) {
        cipher.requireConfigured();
        String email=EmailAddresses.normalize(suppliedEmail);
        passwords.encode(secrets.generate());
        transactions.executeWithoutResult(status->{
            var found=users.findByEmailNormalized(email);
            if(found.isEmpty())return;
            var user=users.findLockedById(found.get().getId()).orElseThrow();
            if(user.getState()!=AccountState.UNVERIFIED || user.getVerifiedAt()!=null)return;
            var now=clock.instant();
            // Serialize issuance on the account and coalesce rapid retries.
            if(tokens.findByUserIdAndPurpose(user.getId(),TokenPurpose.VERIFY_EMAIL).stream()
                    .anyMatch(t->t.getCreatedAt().isAfter(now.minusSeconds(60))))return;
            tokens.revokeUnconsumedForUserAndPurpose(user.getId(),TokenPurpose.VERIFY_EMAIL,now);
            user=users.findById(user.getId()).orElseThrow();
            String raw=secrets.generate();
            var token=tokens.saveAndFlush(new AccountToken(user,secrets.digest(raw),TokenPurpose.VERIFY_EMAIL,now));
            outbox.enqueue(token,raw,traceId);
        });
    }
}
