package com.ayaantrix.collector.branding;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/branding/invitation")
public class InvitationBrandingController {
    private final InvitationBrandingService service;
    public InvitationBrandingController(InvitationBrandingService service) { this.service = service; }
    public record Preview(String token, boolean team) {
        @Override public String toString() { return "InvitationBrandingPreview[redacted]"; }
    }
    @PostMapping
    public ResponseEntity<BrandImageService.Image> preview(@RequestBody Preview input) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(service.preview(input.token(), input.team()));
    }
}
