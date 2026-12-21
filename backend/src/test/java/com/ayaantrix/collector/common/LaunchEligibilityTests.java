package com.ayaantrix.collector.common;

import com.ayaantrix.collector.common.error.ApiException;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import static org.junit.jupiter.api.Assertions.*;

class LaunchEligibilityTests {
    @Test void productionRequiresExplicitConfirmation() {
        for (Boolean value : new Boolean[]{null, false}) {
            ApiException error = assertThrows(ApiException.class,
                    () -> LaunchEligibility.require(true, value));
            assertEquals(HttpStatus.FORBIDDEN, error.getStatus());
            assertEquals("ELIGIBILITY_REQUIRED", error.getCode());
        }
        assertDoesNotThrow(() -> LaunchEligibility.require(true, true));
    }

    @Test void existingLocalFixturesRemainSupported() {
        assertDoesNotThrow(() -> LaunchEligibility.require(false, null));
    }
}
