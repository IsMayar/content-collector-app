package com.ayaantrix.collector.auth.service;

import com.ayaantrix.collector.common.error.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.*;
import java.time.*;
import java.sql.Timestamp;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.HexFormat;

@Component
public class AccountRequestLimiter {
    private final JdbcTemplate jdbc;
    private final Clock clock;
    @org.springframework.beans.factory.annotation.Autowired(required=false)
    private io.micrometer.core.instrument.MeterRegistry meters;
    public AccountRequestLimiter(JdbcTemplate jdbc, Clock clock) { this.jdbc=jdbc; this.clock=clock; }
    @Transactional(propagation=Propagation.REQUIRES_NEW)
    public void check(String operation, String address, int limit) {
        checkWindow(operation,address,limit,java.time.temporal.ChronoUnit.MINUTES,true);
    }
    // Workspace writes already hold the tenant lock. Count admitted operations in
    // the same transaction, rather than borrowing a second connection under that lock.
    @Transactional(propagation=Propagation.MANDATORY,noRollbackFor=ApiException.class)
    public void checkWorkspace(String operation, String address, int limit) {
        checkWindow(operation,address,limit,java.time.temporal.ChronoUnit.MINUTES,false);
    }
    @Transactional(propagation=Propagation.MANDATORY,noRollbackFor=ApiException.class)
    public void checkWorkspaceDaily(String operation, String address, int limit) {
        checkWindow(operation,address,limit,java.time.temporal.ChronoUnit.DAYS,false);
    }
    private void checkWindow(String operation,String address,int limit,java.time.temporal.ChronoUnit unit,boolean cleanup) {
        Instant now=clock.instant();
        Instant window=now.truncatedTo(unit);
        // Bound retained limiter metadata to one day; no raw IP is persisted.
        if(cleanup)jdbc.update("delete from collector.account_request_limits where window_start < ?",Timestamp.from(now.minusSeconds(86400)));
        Integer count=jdbc.queryForObject("""
                insert into collector.account_request_limits(operation,key_hash,window_start,request_count)
                values (?,?,?,1) on conflict(operation,key_hash) do update set
                request_count=case when account_request_limits.window_start < excluded.window_start then 1
                    else least(account_request_limits.request_count+1,1000000) end,
                window_start=greatest(account_request_limits.window_start,excluded.window_start)
                returning request_count
                """,Integer.class,operation,hash(operation+":"+address),Timestamp.from(window));
        if (count != null && count > limit) {
            if(meters!=null)meters.counter("collector.api.rate.rejected","operation",operation).increment();
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,"RATE_LIMITED","Too many attempts. Please wait before trying again.");
        }
    }
    private String hash(String value) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8))); }
        catch (NoSuchAlgorithmException error) { throw new IllegalStateException("SHA-256 is unavailable."); }
    }
}
