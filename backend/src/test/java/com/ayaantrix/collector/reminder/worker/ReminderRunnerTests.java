package com.ayaantrix.collector.reminder.worker;

import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class ReminderRunnerTests {
    @Test void schedulingFailureDoesNotPreventBoundedDispatch() {
        var worker=mock(ReminderWorker.class);
        doThrow(new IllegalStateException("synthetic failure")).when(worker).schedule();
        when(worker.dispatchOne()).thenReturn(true);
        var registry=new SimpleMeterRegistry();
        try{
            new ReminderRunner(worker,registry).tick();
            verify(worker,times(25)).dispatchOne();
            assertThat(registry.get("collector.reminder.schedule.failures").counter().count()).isEqualTo(1);
            assertThat(registry.get("collector.reminder.dispatch.failures").counter().count()).isZero();
        }finally{registry.close();}
    }
    @Test void failedDispatchStopsCurrentBatchAndCountsFailure() {
        var worker=mock(ReminderWorker.class);
        when(worker.dispatchOne()).thenThrow(new IllegalStateException("synthetic failure"));
        var registry=new SimpleMeterRegistry();
        try{
            new ReminderRunner(worker,registry).tick();
            verify(worker).schedule();
            verify(worker).dispatchOne();
            assertThat(registry.get("collector.reminder.dispatch.failures").counter().count()).isEqualTo(1);
        }finally{registry.close();}
    }
}
