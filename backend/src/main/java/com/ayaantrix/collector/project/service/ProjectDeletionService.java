package com.ayaantrix.collector.project.service;
import com.ayaantrix.collector.project.repository.ProjectDeletionRepository;
import com.ayaantrix.collector.project.security.ProjectAuthorization;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.*;

@Service
@Transactional
public class ProjectDeletionService {
    private final ProjectAuthorization auth;
    private final ProjectDeletionRepository jobs;
    public ProjectDeletionService(ProjectAuthorization auth,ProjectDeletionRepository jobs){this.auth=auth;this.jobs=jobs;}
    public Map<String,Object> status(UUID workspace,UUID project) {
        auth.access(workspace,true);
        return jobs.status(workspace,project).orElseThrow(ProjectAuthorization::missing);
    }
}
