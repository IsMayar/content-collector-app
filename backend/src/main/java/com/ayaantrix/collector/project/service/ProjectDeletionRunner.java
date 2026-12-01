package com.ayaantrix.collector.project.service;

import jakarta.annotation.PreDestroy;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.SmartLifecycle;
import org.springframework.stereotype.Component;
import java.util.concurrent.*;

@Component
@ConditionalOnProperty(name="collector.deletion.worker-enabled",havingValue="true")
public class ProjectDeletionRunner implements SmartLifecycle {
    private final ProjectDeletionWorker worker;
    private ScheduledExecutorService executor;
    private volatile boolean running;
    public ProjectDeletionRunner(ProjectDeletionWorker worker) { this.worker=worker; }
    public synchronized void start() {
        if(running)return;
        running=true;
        executor=Executors.newSingleThreadScheduledExecutor(r->{var t=new Thread(r,"project-deletion-worker");t.setDaemon(true);return t;});
        executor.scheduleWithFixedDelay(()->{try{worker.dispatchOne();}catch(RuntimeException ignored){/* Durable retries; no payload logging. */}},10,10,TimeUnit.SECONDS);
    }
    public boolean isRunning(){return running;}
    @PreDestroy public synchronized void stop() {
        running=false;
        if(executor!=null) {
            executor.shutdown();
            try{if(!executor.awaitTermination(30,TimeUnit.SECONDS))executor.shutdownNow();}
            catch(InterruptedException interrupted){Thread.currentThread().interrupt();executor.shutdownNow();}
        }
    }
}
