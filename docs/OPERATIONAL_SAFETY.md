# Operational safety for unlimited allowances

Unlimited client contacts (all plans) and Agency seats are commercial allowances, not unlimited delivery or infrastructure resources. Project and storage limits remain in force.

## Application controls

| Setting | Default | Scope |
| --- | ---: | --- |
| AUTHENTICATED_API_PER_MINUTE | 1200 | Authenticated product actor |
| PUBLIC_PROJECT_API_PER_MINUTE | 600 | Public project-route source IP |
| CONTACT_CREATION_PER_MINUTE | 120 | Workspace |
| INVITATIONS_PER_MINUTE | 60 | Workspace |
| INVITATIONS_PER_RECIPIENT_MINUTE | 10 | Workspace and normalized email |
| WORKSPACE_EMAILS_PER_DAY | 300 | Workspace, invitations and new reminder preparation combined |

Fixed windows reset at the next UTC minute/day. PostgreSQL counters are shared across replicas. These defaults are operational starting points, not measured capacity guarantees. Existing authentication/link protections, reminder recipient cooldowns, delivery deduplication and grant rechecks remain active. Rate failures use HTTP 429; exhausted daily delivery budgets do not revoke previously issued links. Provider retries and registration emails have separate delivery paths; configure external provider account-wide spending controls too.

File limits, workspace reservation accounting, private signed downloads, scanner checks and upload validation remain independent of contact counts. No file-size allowance was increased.

The contact and team management lists request 25 entries per page; the API accepts page sizes 1–100. Existing selector/lookup calls retain their legacy response contract, and pending invitations remain visible across team pages. Project/customer listings and reminder history already support pagination. Further work for exceptionally large tenants: paginate selection workflows, pending invitations and per-project reminder recipient scans; benchmark indexed queries and queue processing before high-volume rollout.

Only Agency permits non-owner team access. At the effective lower plan, the owner retains permitted access and teammate membership/contributions remain stored; access resumes on eligible upgrade. Existing contact records remain intact and cannot cause a commercial downgrade conflict. Finite project/seat/storage restrictions and other feature checks remain applicable.

## Private monitoring

Micrometer exposes aggregate storage used/reserved, email/reminder/AI/export queue depth, uncertain reminder delivery count, recorded AI cost (microusd) and rate-limit rejection counters. No tenant IDs, recipient addresses or tokens are metric labels. Standard JVM and request metrics remain available. Set OPS_JMX_ENABLED=true only for a controlled operator environment to access management health/metrics through local or securely configured private JMX. Public HTTP Actuator exposure remains health-only. Do not expose JMX directly to the Internet.

## Deployment verification still required

- Configure ingress/WAF rate and body-size limits; configure trusted proxy handling explicitly rather than trusting arbitrary forwarded IP headers.
- Connect private metrics collection, dashboards and alerting; establish queue age, failure, storage and resource thresholds from observed workloads.
- Configure provider-wide cost budgets/alerts and reconcile actual invoices; the AI ledger is not a complete infrastructure bill.
- Load-test realistic concurrent tenants and large workspaces, including database/connection pool, storage, worker throughput and email provider limits.
- Verify backups, restore drills and real payment-provider sandbox transitions.

This repository change does not deploy or configure external infrastructure, providers, dashboards or alerts.

## Phase 3: reminder queue recovery

Expired SENDING leases are recovered in deterministic batches of at most 100 rows, using row locking with SKIP LOCKED. They remain UNKNOWN and are never automatically resent. A partial index supports expired-lease scans. Additional partial indexes support project queued-delivery discovery and recent recipient sends; benchmark query plans on representative data before expanding traffic. The migration creates regular transactional indexes, so plan its application before launch or during a maintenance window on an existing large database. Contact-selection pagination, worker throughput/load measurements, and real hosted operations remain outstanding.

Reminder scheduling reads at most 100 contacts per transaction and processes at most 100 pages per scheduling invocation. The worker resumes from its in-memory project/contact cursor on the next invocation; restart safely begins a new scan under existing occurrence deduplication and delivery caps. Each page rechecks current project, plan and policy while holding the existing locks. Newly added contacts before the cursor are visited on the next full scan. Very large tenants can still delay later projects within a scan; measure throughput and scan age before increasing volume. The cursor is not shared across replicas; the initial single-backend-instance requirement remains.

The Team screen now requests independent member and pending-invitation pages (25 each); the optional invitePage/inviteSize parameters retain the older response contract for legacy callers. The server validates page sizes and authorizes owners before reading invitation data. Reserved-seat totals count all valid pending invitations, not just the displayed page. Legacy member selectors and older API clients still have unbounded response paths; migrate them before high-volume rollout.
