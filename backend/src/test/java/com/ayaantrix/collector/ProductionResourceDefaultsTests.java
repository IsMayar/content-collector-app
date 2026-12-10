package com.ayaantrix.collector.common;

import java.util.Properties;
import org.junit.jupiter.api.Test;
import org.springframework.core.env.PropertiesPropertySource;
import org.springframework.mock.env.MockEnvironment;

import static org.junit.jupiter.api.Assertions.*;

class ProductionResourceDefaultsTests {
    private MockEnvironment production() throws Exception {
        var props = new Properties();
        try (var input = getClass().getResourceAsStream("/application-production.properties")) {
            assertNotNull(input);
            props.load(input);
        }
        var env = new MockEnvironment();
        env.getPropertySources().addLast(new PropertiesPropertySource("production-fixture", props));
        return env;
    }

    @Test void keepsBurstCapacityAndAllowsIdleConnectionsToRetire() throws Exception {
        var env = production();
        assertEquals(10, env.getRequiredProperty("spring.datasource.hikari.maximum-pool-size", Integer.class));
        assertEquals(2, env.getRequiredProperty("spring.datasource.hikari.minimum-idle", Integer.class));
        assertEquals(120000L, env.getRequiredProperty("spring.datasource.hikari.idle-timeout", Long.class));
        assertEquals(2000L, env.getRequiredProperty("collector.delivery.poll-ms", Long.class));
    }

    @Test void operatorCanRestoreOrTuneTheBaselineWithoutRebuilding() throws Exception {
        var env = production();
        env.setProperty("PRODUCTION_DB_POOL_MAX", "12");
        env.setProperty("PRODUCTION_DB_POOL_MIN_IDLE", "3");
        env.setProperty("PRODUCTION_DB_IDLE_TIMEOUT_MS", "180000");
        env.setProperty("ACCOUNT_DELIVERY_POLL_MS", "1000");
        assertEquals(12, env.getRequiredProperty("spring.datasource.hikari.maximum-pool-size", Integer.class));
        assertEquals(3, env.getRequiredProperty("spring.datasource.hikari.minimum-idle", Integer.class));
        assertEquals(180000L, env.getRequiredProperty("spring.datasource.hikari.idle-timeout", Long.class));
        assertEquals(1000L, env.getRequiredProperty("collector.delivery.poll-ms", Long.class));
    }
}
