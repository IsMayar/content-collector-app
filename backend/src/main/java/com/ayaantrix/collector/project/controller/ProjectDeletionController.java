package com.ayaantrix.collector.project.controller;
import com.ayaantrix.collector.project.service.ProjectDeletionService;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@RestController
public class ProjectDeletionController {
    private final ProjectDeletionService service;
    public ProjectDeletionController(ProjectDeletionService service){this.service=service;}
    @GetMapping("/api/v1/workspaces/{workspace}/project-deletions/{project}")
    ResponseEntity<Map<String,Object>> status(@PathVariable UUID workspace,@PathVariable UUID project) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.status(workspace,project));
    }
}
