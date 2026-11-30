package com.ayaantrix.collector.auth.dto;

import jakarta.validation.constraints.*;

public final class AccountUpdateRequests {
    private AccountUpdateRequests() {}
    public record Profile(@NotBlank @Size(max=100) String displayName) {}
    public record Password(@NotBlank @Size(max=128) String currentPassword,
                           @NotBlank @Size(min=12,max=128) String newPassword) {
        @Override public String toString() { return "PasswordChange[redacted]"; }
    }
}
