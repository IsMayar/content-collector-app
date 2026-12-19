# Scheduled backup preparation — not activated

The existing snapshot and recovery scripts remain the source of truth. This adapter is an optional systemd scheduling template, not a live backup service. No provider or new paid resource is required by this change.

## Before installing or enabling

- Select an existing, independently administered encrypted destination. Verify the actual rclone crypt settings, independent key custody, credentials, metadata preservation, quotas and recovery. A crypt name alone is insufficient. Do not use the London scanner as a customer backup destination without privacy review.
- Provision a dedicated non-root backup account on an approved trusted host with private database connectivity, PostgreSQL 18-compatible tools, verified TLS, rclone and flock. Do not publish the database. Set up encrypted scratch under /var/lib/asanshare-backup and protected external configuration; do not commit secrets.
- Establish a real persistent writer fence covering every application, worker, signed PUT URL, webhook, external writer and lifecycle job. Wait for in-flight writes and outstanding signed URLs. The fence must persist until explicit operator release; the verification executable must be installed by the operator, protected against modification by the backup account, and return nonzero whenever coverage is uncertain. A constant success command, a static variable or a momentary health check is not a fence. No checker implementation is supplied because the deployed control plane is not yet verified.
- Configure BACKUP_FENCE_CHECK, BACKUP_LOCK_DIR=/run/asanshare-backup and all required snapshot variables in the protected environment file. Keep RCLONE_CONFIG and PGPASSFILE in protected approved locations readable by the backup account. Use verified TLS and an independent source-read/destination-write identity.
- Confirm the scheduled window, downtime implications, retention, recovery objectives, incident alerts and cost limits. The 03:00 UTC schedule is a proposed default, not an approved live schedule.
- Perform a hosted manual snapshot and isolated restore, including metadata and object reconciliation. Recheck the fence and alerting before activation.

The adapter rejects static BACKUP_QUIESCED attestations, requires a verified persistent fence before invoking snapshot.sh, prevents overlapping runs on one host and checks the fence again afterward. It never releases writers automatically. A failed post-check means the snapshot must be quarantined from recovery selection pending operator review, even if snapshot.sh already wrote COMPLETE. It does not prove that the fence was continuously valid; that guarantee is the responsibility of the reviewed mechanism.

Install the units only after the above gates are satisfied. Run systemd-analyze verify on the installed units, review journal access and alert routing, and test a failed preflight. Do not enable the timer simply because CI passes. The timer has no automatic catch-up and no deletion or retention job. Any retention policy requires separate approval and verified restores. 
