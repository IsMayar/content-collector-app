package com.ayaantrix.collector.branding;

import com.ayaantrix.collector.clientaccess.security.ClientSessionCookies;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.io.IOException;
import java.util.UUID;

@RestController
@RequestMapping(value = "/api/v1", produces = MediaType.APPLICATION_JSON_VALUE)
public class BrandImageController {
    private final BrandImageService service;
    private final BrandImageNormalizer normalizer;
    private final ClientSessionCookies cookies;

    public BrandImageController(BrandImageService service, BrandImageNormalizer normalizer, ClientSessionCookies cookies) {
        this.service = service;
        this.normalizer = normalizer;
        this.cookies = cookies;
    }

    @GetMapping("/branding/me")
    public ResponseEntity<BrandImageService.Image> photo() { return response(service.photo()); }

    @PutMapping(value = "/branding/me", consumes = {MediaType.APPLICATION_OCTET_STREAM_VALUE, MediaType.IMAGE_PNG_VALUE, MediaType.IMAGE_JPEG_VALUE})
    public ResponseEntity<BrandImageService.Image> uploadPhoto(HttpServletRequest request) throws IOException {
        service.authorizePhoto();
        return response(service.savePhoto(normalizer.normalize(request.getInputStream())));
    }

    @DeleteMapping("/branding/me")
    public ResponseEntity<BrandImageService.Image> removePhoto() { return response(service.savePhoto(null)); }

    @GetMapping("/branding/workspaces/{workspace}/logo")
    public ResponseEntity<BrandImageService.Image> logo(@PathVariable UUID workspace) {
        return response(service.logo(workspace));
    }

    @PutMapping(value = "/branding/workspaces/{workspace}/logo", consumes = {MediaType.APPLICATION_OCTET_STREAM_VALUE, MediaType.IMAGE_PNG_VALUE, MediaType.IMAGE_JPEG_VALUE})
    public ResponseEntity<BrandImageService.Image> uploadLogo(@PathVariable UUID workspace, HttpServletRequest request) throws IOException {
        service.authorizeLogo(workspace);
        return response(service.saveLogo(workspace, normalizer.normalize(request.getInputStream())));
    }

    @DeleteMapping("/branding/workspaces/{workspace}/logo")
    public ResponseEntity<BrandImageService.Image> removeLogo(@PathVariable UUID workspace) {
        return response(service.saveLogo(workspace, null));
    }

    @GetMapping("/branding/workspaces/{workspace}/members/{member}/photo")
    public ResponseEntity<BrandImageService.Image> memberPhoto(@PathVariable UUID workspace, @PathVariable UUID member) {
        return response(service.memberPhoto(workspace, member));
    }

    @GetMapping("/client/projects/{project}/branding")
    public ResponseEntity<BrandImageService.Image> clientLogo(@PathVariable UUID project, HttpServletRequest request) {
        return response(service.clientLogo(cookies.read(request), project));
    }

    private static ResponseEntity<BrandImageService.Image> response(BrandImageService.Image value) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(value);
    }
}
