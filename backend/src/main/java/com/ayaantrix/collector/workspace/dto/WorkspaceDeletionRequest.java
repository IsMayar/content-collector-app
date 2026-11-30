package com.ayaantrix.collector.workspace.dto;
import jakarta.validation.constraints.*;
public record WorkspaceDeletionRequest(@NotBlank @Size(max=128) String currentPassword,@NotBlank @Size(max=150) String confirmation) {
    @Override public String toString(){return "WorkspaceDeletionRequest[redacted]";}
}
