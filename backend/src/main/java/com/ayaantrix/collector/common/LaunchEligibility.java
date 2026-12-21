package com.ayaantrix.collector.common;

import com.ayaantrix.collector.common.error.ApiException;
import org.springframework.http.HttpStatus;

/** Checks a self-attestation, not independently verified age or parental consent. */
public final class LaunchEligibility {
    private LaunchEligibility() {}

    public static void require(boolean required, Boolean confirmed) {
        if (required && !Boolean.TRUE.equals(confirmed)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "ELIGIBILITY_REQUIRED",
                    "Complete the eligibility check before continuing.");
        }
    }
}
