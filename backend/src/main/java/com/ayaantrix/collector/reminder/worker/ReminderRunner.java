package com.ayaantrix.collector.reminder.worker;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "collector.reminders.worker-enabled", havingValue = "true")
public class ReminderRunner {
    private static final Logger LOG = LoggerFactory.getLogger(ReminderRunner.class);
    private final ReminderWorker worker;
    private final Counter scheduleFailures;
    private final Counter dispatchFailures;

    public ReminderRunner(ReminderWorker worker, MeterRegistry registry) {
        this.worker = worker;
        this.scheduleFailures = registry.counter("collector.reminder.schedule.failures");
        this.dispatchFailures = registry.counter("collector.reminder.dispatch.failures");
    }

    @Scheduled(fixedDelayString = "${collector.reminders.poll-ms:30000}")
    public void tick() {
        try {
            worker.schedule();
        } catch (RuntimeException failure) {
            scheduleFailures.increment();
            LOG.warn("Reminder scheduling failed; queued deliveries remain eligible for dispatch.");
        }
        try {
            for (int i = 0; i < 25 && worker.dispatchOne(); i++) {}
        } catch (RuntimeException failure) {
            dispatchFailures.increment();
            LOG.warn("Reminder dispatch interrupted; delivery state will be checked on the next poll.");
        }
    }
}
