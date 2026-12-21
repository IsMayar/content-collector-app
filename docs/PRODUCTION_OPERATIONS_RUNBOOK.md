# AsanShare production operations and rollback runbook

Status: operator preparation only. No new subscriptions, alert delivery, runtime monitoring, public endpoints, deployment, backup execution or launch are authorized by this file. Every hosted gate remains open until observed and recorded. Follow [release acceptance](RELEASE_ACCEPTANCE.md), [portable deployment](PORTABLE_DEPLOYMENT.md), [production security](PRODUCTION_SECURITY.md), [private ingress](PRIVATE_INGRESS_CANDIDATE.md) and the [resource baseline](PHASE_7A_RESOURCE_BASELINE.md).

## Operating boundary and current staging

- Cloudflare Pages serves Access-protected staging; private Worker, private Railway tunnel, Java service and PostgreSQL form the intended API path. No public backend, database proxy, Worker preview/public route, Actuator or JMX endpoint.
- Disconnected staging intentionally returns 503/no-store on the API. It is not a live service failure or evidence of backend health. The authenticated bridge probe proves only the configured hop it tests; the private health probe is a later approved test. Do not turn forwarding on to diagnose staging.
- Scanner and secure processing are postponed, not waived. Do not apply staged Railway changes merely for a health check. Production startup requires the core dependencies and guard. Maintain one backend replica and sandbox-only billing until independently approved otherwise.
- Before changes, inspect the actual project/environment, pending patch and affected resources. Do not accept a combined patch containing unrelated or destructive edits. Capture rollback references without reading or recording secret values. Cost-bearing changes and hard spending limits need explicit operator approval.

## Monitoring using existing providers

Use provider consoles and access-controlled operator sessions; do not add a monitoring service or expose a port. Railway health check targets /actuator/health privately; the backend exposes only health over HTTP with details/components hidden and JMX disabled by default. A green deployment or health check does not prove end-user journeys. For queue and JVM metrics, use reviewed private operator access only; no public metrics endpoint or arbitrary remote JMX.

| Signal | Where to inspect | Proposed initial investigation trigger |
| --- | --- | --- |
| Pages and API availability | Cloudflare deployments, request/error analytics where available; approved synthetic staging account | Unexpected public route failure or API 5xx after activation; disconnected staging 503 is expected |
| Private ingress | Tunnel status, Worker exceptions and authorized exact probe | Unexpected tunnel loss, failed authenticated probe during an approved test, any public origin exposure |
| Java resources | Railway CPU, memory/RSS, restarts and deployment health; private JVM metrics if available | Any OOM/restart; peak RSS at or above 75% of limit in the representative workload; sustained CPU above 80% for 15 minutes as a provisional warning |
| Database | Railway volume usage and private database stats, pool acquisition/pending | Volume above 70% warning/85% urgent; sustained pool wait, blocked queries or connections approaching the agreed usable budget |
| Latency and errors | Approved synthetic tests, provider metrics, sanitized correlation IDs | Set p95 and 5xx thresholds from the measured staging baseline; provisional investigation for repeated unexpected failures, not a claimed SLO |
| File/export/delivery workers | Private aggregate job counts/oldest age, provider status | Stuck jobs, increasing oldest age beyond reviewed retry/lease timing, scanner unavailable, or reconciliation backlog; never replay UNKNOWN jobs blindly |
| R2, Resend, Stripe | Provider usage/status dashboards, approved sandbox evidence | Unexpected growth, quota exhaustion, delivery rejection or payment mismatch; no new paid features or live charges |
| Recovery and spending | Independent snapshot COMPLETE marker, measured restore evidence, existing provider budget/usage views | Missed approved daily snapshot, failed verification or forecast exceeding the operator-approved budget |

These are proposed triage thresholds, not configured alarms or contractual SLOs. Validate availability and cost of each provider feature on the current plan; use manual reviews if native alerts are unavailable. Set actual recipients, time zone, escalation owner, budget and thresholds before launch. Verify receipt of a controlled test alert without intentionally disrupting service. Review usage daily during initial launch and after deployments; weekly thereafter if stable. Measure comparable workloads following the resource baseline, not idle measurements alone.

## Safe evidence and errors

Record UTC time, environment, exact Git SHA, image/artifact digest, provider deployment IDs, sanitized correlation IDs, aggregate counts, observed symptoms and operator decisions in a restricted incident record. Never copy JWTs, cookies, authorization headers, private keys, passwords, signed URLs, email bodies, customer content or raw provider webhook payloads into tickets, chat, logs or CI artifacts. Keep SQL statement/bind/extract/error logging disabled as configured. Review platform request logging/tracing and retention before activation; do not assume application settings control provider logs. Use synthetic staging data for troubleshooting, and redact any sample before sharing.

## Release checklist (not yet performed)

1. Record the reviewed exact commit, successful required CI on that candidate and merged main, tested immutable backend digest and frontend checksum; preserve prior artifacts, Worker versions, Access policy and environment configuration references in a protected inventory. A local Docker build or synthetic CI restore is not hosted acceptance.
2. Verify secure processing/ClamAV, private PostgreSQL verified TLS, stable protected keys, private R2 buckets and CORS, email, sandbox Stripe, independent encrypted DB plus both bucket snapshot and isolated restore. Check all writers fenced and prove actual recovery, not simply dump creation. Establish approved retention, recovery point/time objectives, contact and cost limits.
3. Review Railway staged resources and exact variable configuration without printing credentials; obtain separate deployment approval. Start only the approved private services, verify migrations and health, measure resources and keep forwarding disabled. Do not proceed on failed migrations, unsafe configuration, or missing scanner.
4. Follow the authenticated private probe runbook: verify both bridge hops, rate bindings, actual private transport and canonical HTTPS. The approved health test is separate from user traffic. Remove temporary probe opt-ins after acceptance. Approve forwarding only after actual runtime tests, including cookies, direct-route denial, client attribution and webhook isolation.
5. With controlled accounts, run hosted acceptance and device/security checks; verify private monitoring, alerts and restore/rollback rehearsal. Keep public DNS/onboarding and live billing separate, explicitly approved gates.

## Incident response and rollback

For an unexpected availability, integrity, security or cost issue: declare an incident and record start time, owner, affected environment and symptoms. Stop new releases, disable the approved API forwarding switches if necessary to fail closed, retain Access and deny public origin routes. Use the reviewed disconnected Pages artifact for maintenance only if the protected domain/policy and no-store behavior remain intact. Do not expose a temporary public backend or disable scanning. If writes must be stopped, disabling forwarding alone is insufficient: fence workers, callbacks, signed uploads and other writers as described in portable deployment. Drain safely, preserve evidence, and assess customer impact and possible data loss before acting. For credential exposure, restrict access and follow key-specific revocation/rotation; do not rotate indiscriminately or publish logs.

| Failure | Recovery decision |
| --- | --- |
| Frontend/Worker regression with compatible API | Restore the exact reviewed previous protected artifact/version; keep API disabled if compatibility or Access cannot be demonstrated. Recheck policy, route restrictions, flags and headers. |
| Backend regression before schema change | Redeploy the exact last known good immutable backend image and compatible configuration only after verifying schema, keys and dependency compatibility. Do not rebuild from a floating tag. |
| Failed or incompatible Flyway migration | Stop writes; inspect migration status with restricted access. Prefer a reviewed forward fix or coordinated recovery; never edit applied migrations or blindly roll back the image. |
| Database/storage corruption or loss | Choose an independently verified COMPLETE snapshot, restore into fresh isolated database/private buckets, reconcile object references, jobs and deletion tombstones, and measure loss window. Never restore over live data in a drill or resend historical email/payment jobs. |
| Provider outage, budget anomaly or secret compromise | Maintain fail-closed private boundary, disable affected optional functionality where safely supported, escalate to provider/owner; rotate affected secrets with documented recovery and reconcile unknown outcomes. |

Before any production rollback, confirm operator approval, exact target artifacts, schema compatibility, backup availability and potential loss; keep a single writer. Do not delete source volumes or snapshots until acceptance and approved retention permit. On recovery, verify private health, authorized and unauthorized paths, no-store, login/session/tenant isolation, storage/worker and sandbox provider behavior as applicable. Resume traffic in approved stages; record recovery time, observed loss, incident closure and follow-up fixes. Notify affected users or authorities as required by the applicable incident obligations and approved communications procedure.

## Evidence record template

Keep this record outside the release-trigger file and never include secrets.

- Environment and UTC time:
- Operator/approver and incident contact (restricted record):
- Candidate SHA, exact CI links and artifact digests:
- Previous verified artifacts and configuration references:
- Actual dashboard metrics, workload, budget and alert receipt evidence:
- Backup snapshot verification, restore test, measured RPO/RTO:
- Rollback rehearsal results and compatibility decision:
- Outstanding blockers and next approved action:

No box is considered complete merely because this runbook exists.

## Production PostgreSQL TLS enforcement and recovery

Verified on 20 December 2026.

- Service: Postgres-loQn, production environment.
- PostgreSQL version: 18.7.
- HBA configuration: /var/lib/postgresql/data/pgdata/pg_hba.conf
- Configuration resides on the persistent database volume.
- Remote TLS connections require SCRAM-SHA-256.
- Remote plaintext connections are explicitly rejected.
- Existing local and loopback rules remain unchanged.
- Configuration validation and reload succeeded.
- Live verify-full, TLS 1.3 and API health checks passed.
- Redeployment persistence has not yet been verified.

Configuration backup:

/var/lib/postgresql/data/pgdata/pg_hba.conf.pre-tls-enforcement.20261220T144117Z.bak

Original SHA-256:

31f65ccbe621d83a6ac98fad2428bc075a05a566a32bc869da7313b9e34a7349

Updated SHA-256:

cbbdc99b2c37f3e186359a7313f10764d76d0f371b5bbb408cd0537a663ee276

Recovery procedure:

1. Obtain operator approval and confirm the production service.
2. Inspect HBA rules, certificate validity and database health.
3. Verify the original configuration backup checksum.
4. Preserve the current configuration before any recovery edit.
5. Prefer correcting the TLS configuration without weakening it.
6. If explicitly approved, restore the verified HBA backup
   atomically while preserving postgres ownership and mode 600.
7. Validate pg_hba_file_rules and reload the configuration.
8. Verify database connectivity and private API health.
9. Record the security impact and reapply TLS enforcement
   before public launch.

Restoring the original HBA policy reintroduces remote plaintext
acceptance. It is an emergency recovery action, not an accepted
steady-state security configuration.

This configuration backup is not a database data backup.
Automated database backups remain deferred.
