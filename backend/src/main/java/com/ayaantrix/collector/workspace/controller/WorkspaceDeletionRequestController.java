package com.ayaantrix.collector.workspace.controller;
import com.ayaantrix.collector.workspace.dto.WorkspaceDeletionRequest;
import com.ayaantrix.collector.workspace.service.WorkspaceDeletionRequestService;
import jakarta.validation.Valid;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import java.util.*;
@RestController
@RequestMapping("/api/v1/workspaces/{workspace}/deletion-request")
public class WorkspaceDeletionRequestController {
    private final WorkspaceDeletionRequestService service;
    public WorkspaceDeletionRequestController(WorkspaceDeletionRequestService service){this.service=service;}
    @PostMapping ResponseEntity<Map<String,Object>> request(@PathVariable UUID workspace,@Valid @RequestBody WorkspaceDeletionRequest input){return ResponseEntity.accepted().cacheControl(CacheControl.noStore()).body(service.request(workspace,input));}
    @GetMapping ResponseEntity<Map<String,Object>> status(@PathVariable UUID workspace){return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.status(workspace));}
}
