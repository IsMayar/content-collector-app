# AsanShare — Phase 7C performance and validation

Repository work only; no new hosting purchase, production traffic, or hosted benchmark claim. Phase 7B is deferred by the operator for cost reasons and remains a launch blocker. Do not bypass malware scanning, sandbox isolation or access controls.

## Reproduce existing isolated regression and new monitoring coverage

From backend with Java 21, Maven and Docker available:

    docker build -t collector-image-worker:t19 storage/image-worker
    mvn -Dtest=ProductionResourceDefaultsTests test
    mvn -Dtest=ProjectFoundationTests#concurrentTenantContactPageReadsStayBounded test
    mvn -Dtest=AttachmentStorageTests#privateAttachmentQueueMetricsDistinguishDueFutureAndLeasedJobs test
    mvn clean verify

The contact regression uses 1,000 synthetic contacts, four tenants and 80 authenticated paginated requests. The new attachment metric regression uses the existing disposable PostgreSQL and synthetic upload fixtures to cover empty, due, expired, future, actively leased and reserved states. It tests aggregate gauges, not hosted throughput. Existing attachment storage tests also exercise scanning and sandbox processing. Run the complete release acceptance CI for the exact candidate and merged commit.

## Measurement checklist (no extra paid service required for local/CI checks)

- Use the existing isolated fixture infrastructure; never benchmark customer data or send live emails/payments. Record Git SHA, JVM flags, actual cgroup limits, machine, database and workload. Compare Phase 7A before/after with identical workload and at least three repetitions; use the baseline plan for idle, concurrent and file/export cases.
- Observe process/container RSS, CPU, JVM heap/nonheap and GC, pool active/idle/pending and acquisition time, API p50/p95 and errors. Capture private attachment due/age/expired-lease gauges and existing delivery/export gauges at a modest cadence. Verify queues drain and no unexpected failures or lost jobs. Avoid expensive sampling and never publish private JMX or expand HTTP actuator exposure.
- Test 50 MiB image and 100 MiB document limits, concurrent upload/export workload, malicious fixture rejection, and post-restart recovery with synthetic input and existing security controls. Tests with local services are not proof of Railway compatibility.
- Check existing PostgreSQL index plans using synthetic data; do not add indexes or tune JVM flags based only on idle metrics. Record resource limits, headroom and latency budget before selecting runtime values. No hard heap cap is imposed. Do not claim actual savings without provider usage/invoice evidence.
- Before launch, validate the actual secure worker topology, HTTPS, R2 and backups as required by release acceptance. Keep additional infrastructure purchases deferred. Railway Pro cost estimates are planning targets, not measured charges.
