package com.ayaantrix.collector.project.service;

import com.ayaantrix.collector.project.repository.ProjectDeletionRepository;
import com.ayaantrix.collector.attachment.storage.PrivateObjectStorage;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import java.time.Clock;

@Service
public class ProjectDeletionWorker {
    private final ProjectDeletionRepository jobs;
    private final PrivateObjectStorage storage;
    private final Clock clock;
    private final TransactionTemplate tx;
    public ProjectDeletionWorker(ProjectDeletionRepository jobs,PrivateObjectStorage storage,Clock clock,PlatformTransactionManager manager) {
        this.jobs=jobs;this.storage=storage;this.clock=clock;this.tx=new TransactionTemplate(manager);
    }
    public boolean dispatchOne() {
        var claimed=tx.execute(s->jobs.claim(clock.instant()));
        if(claimed.isEmpty())return false;
        var job=claimed.get();
        try {
            var manifest=tx.execute(s->jobs.manifest(job));
            if(!manifest.isEmpty() && !storage.enabled())throw new IllegalStateException("Private storage unavailable.");
            for(var object:manifest) {
                String scope=job.workspace()+"/"+job.project()+"/";
                if(object.key()==null || !(object.staging()?object.key().startsWith("staging/"+scope):object.key().startsWith("objects/"+scope) || object.key().startsWith("exports/"+scope)))
                    throw new IllegalStateException("Object scope does not match deletion request.");
                if(!Boolean.TRUE.equals(tx.execute(s->jobs.renew(job,clock.instant()))))return true;
                if(object.staging())storage.deleteStaging(object.key());
                else storage.deletePrivate(object.key());
            }
            tx.executeWithoutResult(s->jobs.finish(job,clock.instant()));
        } catch(RuntimeException failure) {
            // Keep the immutable manifest and revoked access. Repeated object deletes are safe.
            tx.executeWithoutResult(s->jobs.retry(job,clock.instant()));
        }
        return true;
    }
}
