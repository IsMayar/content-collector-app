package com.ayaantrix.collector.common.monitoring;

import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.binder.MeterBinder;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** Aggregate operator metrics; never attach workspace identifiers or customer data. */
@Component
public class OperationalMetrics implements MeterBinder {
    private final JdbcTemplate jdbc;
    public OperationalMetrics(JdbcTemplate jdbc){this.jdbc=jdbc;}
    @Override public void bindTo(MeterRegistry registry){
        gauge(registry,"collector.storage.used.bytes","select coalesce(sum(storage_used_bytes),0)::bigint from collector.workspaces");
        gauge(registry,"collector.storage.reserved.bytes","select coalesce(sum(storage_reserved_bytes),0)::bigint from collector.workspaces");
        gauge(registry,"collector.email.queue","select count(*) from collector.outbox_jobs where state in ('QUEUED','RUNNING')");
        gauge(registry,"collector.reminder.queue","select count(*) from collector.reminder_deliveries where state in ('QUEUED','SENDING')");
        gauge(registry,"collector.reminder.unknown","select count(*) from collector.reminder_deliveries where state='UNKNOWN'");
        gauge(registry,"collector.ai.queue","select count(*) from collector.ai_draft_jobs where state in ('QUEUED','RUNNING')");
        gauge(registry,"collector.attachment.processing","select count(*) from collector.file_assets where state='PROCESSING'");
        gauge(registry,"collector.attachment.due","select count(*) from collector.file_assets where state='PROCESSING' and available_at<=now() and (lease_until is null or lease_until<=now())");
        gauge(registry,"collector.attachment.oldest.due.seconds","select coalesce(greatest(0,extract(epoch from now()-min(available_at))),0)::bigint from collector.file_assets where state='PROCESSING' and available_at<=now() and (lease_until is null or lease_until<=now())");
        gauge(registry,"collector.attachment.expired.leases","select count(*) from collector.file_assets where state='PROCESSING' and lease_until<=now()");
        gauge(registry,"collector.export.queue","select count(*) from collector.export_jobs where state in ('QUEUED','RUNNING')");
        gauge(registry,"collector.email.held","select count(*) from collector.outbox_jobs where state='FAILED' and encrypted_payload is not null");
        gauge(registry,"collector.email.oldest.due.seconds","select coalesce(greatest(0,extract(epoch from now()-min(available_at))),0)::bigint from collector.outbox_jobs where state='QUEUED' and available_at<=now()");
        gauge(registry,"collector.reminder.oldest.due.seconds","select coalesce(greatest(0,extract(epoch from now()-min(available_at))),0)::bigint from collector.reminder_deliveries where state='QUEUED' and available_at<=now()");
        gauge(registry,"collector.reminder.expired.leases","select count(*) from collector.reminder_deliveries where state='SENDING' and lease_until<=now()");
        gauge(registry,"collector.export.oldest.due.seconds","select coalesce(greatest(0,extract(epoch from now()-min(available_at))),0)::bigint from collector.export_jobs where state='QUEUED' and available_at<=now()");
        gauge(registry,"collector.ai.cost.microusd","select coalesce(sum(ai_cost_microusd),0)::bigint from collector.usage_periods");
    }
    private void gauge(MeterRegistry registry,String name,String sql){
        Gauge.builder(name,jdbc,source->source.queryForObject(sql,Long.class).doubleValue()).register(registry);
    }
}
