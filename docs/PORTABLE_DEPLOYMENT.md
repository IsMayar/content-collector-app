# ContentFlow — Phase 4 portable deployment

Status: preparation only. No live services provisioned or production credentials committed.

## Build and release

- Backend: build from the backend directory using Dockerfile and the Maven wrapper. The build and runtime images default to Java 21 Temurin tags for development; for release resolve reviewed images to immutable digests, pass BUILD_IMAGE and RUNTIME_IMAGE with image@sha256 values, and record both digests, Git SHA and resulting image digest. Promote the exact tested artifact; do not rebuild for rollback. The container runs without root. The image intentionally does not expose a Docker socket or include secrets.
- Frontend: use Node 24.3.0, npm ci, npm run build from frontend; publish dist. Only public VITE_* values belong in the build. Keep VITE_API_BASE_URL=/api/v1/ and configure the same-origin ingress as described below. Store Git SHA and frontend artifact checksum.
- PostgreSQL: use an ordinary PostgreSQL instance and JDBC URL, separate database credentials, TLS verification in production and Flyway migrations. Do not edit applied migrations. Use SERVER_PORT matching the platform listener and /actuator/health for internal health checks. Supply key files via protected runtime mounts or an approved secret delivery mechanism; follow PRODUCTION_SECURITY.md.
- GitHub Actions validates builds; this change does not automatically deploy to paid services. Configure protected staging and production environments, approvals, scoped credentials and immutable artifact promotion before enabling deployment.

## Provider selection and launch blockers

Frontend: Cloudflare Pages. Backend and PostgreSQL: Railway (conditional on security/runtime feasibility). Storage: Cloudflare R2. Email: Resend. Payments: Stripe. DNS and independent custom domain: Cloudflare. All production values are operator-owned secrets/configuration. Existing storage uses S3 path-style signing and separate staging/private buckets; use private buckets, restrict CORS to the exact frontend origin and validate signed PUT/GET, metadata, checksums, download headers, and object deletion with R2.

The current SandboxedImageProcessor invokes a local Docker CLI with a shared bind-mounted temporary directory, no network, resource caps and non-root isolation. A normal application container alone cannot fulfill that contract. Verify the actual Railway runtime; if it cannot safely host this isolation, implement and test a separate restricted image processing service or choose a Docker-capable host for the backend. Do not mount a privileged Docker socket into the Internet-facing application, disable scanning, relax sandbox constraints or remove image features. ClamAV also requires a reachable private service. Both are launch blockers.

Cloudflare Pages serves static assets; same-origin /api routing needs a verified ingress/proxy that preserves cookies, raw webhook bodies, request IDs, signed origins, security headers and no-store responses. Do not substitute a redirect to another origin. Validate direct ingress trust and rate limiting with the existing production guard, keep exactly one backend replica until shared CSRF sessions are implemented. See PRODUCTION_SECURITY.md and deploy/nginx reference includes. No public origin is activated by this change.

## External backups and recovery

Use a dedicated backup host and independent encrypted object destination (for example a separately administered rclone crypt remote on a second provider). Keep database TLS verification, a minimally privileged backup role, a secure password file or managed secret injection, read-only source storage credentials, and separately scoped destination credentials. Protect encryption keys outside both hosting accounts. Keep scratch files on encrypted storage. Never use public CI artifacts for customer data.

deploy/backup/snapshot.sh creates a unique snapshot, copies a standard PostgreSQL custom dump and both buckets, performs byte-level verification and writes COMPLETE only after success. It never syncs/deletes source objects. Configure source remote paths for the entire staging and private buckets and an independently configured crypt destination. The snapshot preflight requires a configured, named rclone `crypt` destination (name begins with a letter, digit or underscore; the remaining characters may also include dots and hyphens). Ordinary remotes, missing remotes, inline backends and inline option overrides are rejected before the database dump. A crypt remote type alone does not establish that data encryption is enabled or that the underlying destination is independent. Verify actual destination encryption, key custody, independent provider and metadata round-trip before first use. A successful copy is not a successful restore. The portable deployment CI also runs deploy/backup/test-recovery.sh using disposable PostgreSQL, verified TLS and an encrypted local rclone remote to check dump/restore and both object trees. The CI matrix exercises matching PostgreSQL 17 and 18 server/client majors, including the hosted staging database's major version. Both runs must pass. The script defaults to 17 for local use; set RECOVERY_POSTGRES_MAJOR=18 only with matching local client tools. The drill checks server/client major versions. This synthetic drill does not replace hosted recovery evidence or prove Railway-specific TLS, permissions, data, or storage metadata compatibility.

All writers must be fenced before a consistent snapshot: stop app/worker mutations, drain active uploads and wait for outstanding signed PUT URLs to expire, block external writes and lifecycle deletion, and confirm the database/storage state is stable. BACKUP_QUIESCED=yes is an explicit operator attestation, not a lock. Set PGHOST, PGPORT if required, PGDATABASE, PGUSER, PGSSLMODE=verify-full, PGSSLROOTCERT as appropriate, STAGING_SOURCE, PRIVATE_SOURCE, BACKUP_DESTINATION, BACKUP_TMPDIR; invoke bash deploy/backup/snapshot.sh. Do not expose credentials in command arguments. Resume writes only after snapshot success or an explicit abort decision. Automated scheduling is not activated until a safe write fence, retention policy, alerts and credentials exist. Target daily backups and documented RPO/RTO; measure rather than claim them. Retain backups only for the approved privacy/deletion window and restrict restore access.

Restore drill: select a COMPLETE snapshot; download and verify database.sha256, inspect pg_restore --list, restore into a fresh isolated PostgreSQL database with no live credentials, and copy both bucket trees into new private buckets preserving object metadata. Reconcile object references, queued jobs and deletion tombstones; do not resend historical email or payments. Validate login, collection, signed file upload/download, export and deletion with isolated providers, and record timing, counts and discrepancies. Reapply required access controls, roles and CORS separately. Never restore over production in a drill. Document the tested recovery process and repeat before launch.

## Migration and rollback

Export portable PostgreSQL data and object keys/metadata; rehearse in an isolated replacement environment, validate migrations and application configuration, copy and verify objects, drain/fence writes and perform a final consistent snapshot, then change DNS/ingress. Keep source and old artifacts until acceptance; prevent two active writers. Roll back application images only if database schema compatibility is verified; otherwise use a reviewed forward fix or coordinated recovery with explicit data-loss assessment. Preserve credentials and domain ownership independently of a hosting provider.

## Phase 4 acceptance gates

- [ ] Docker build and non-root runtime check pass in CI; digest-pinned release recorded.
- [ ] Full backend and frontend regressions pass.
- [ ] Secure image processing and private ClamAV topology demonstrated on actual target.
- [ ] Same-origin ingress and trusted forwarding proven.
- [ ] Independent backup schedule, encryption and retention configured; restore drill passes.
- [ ] Provider account configuration and migration/rollback rehearsal evidenced.

No gate is satisfied merely by adding configuration or a script.
