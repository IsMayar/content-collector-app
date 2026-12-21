# AsanShare protected production deployment acceptance

Evidence date: 20 December 2026. Status: **not ready for public launch**. This is a sanitized operational evidence ledger for Tasks 4–8 and final acceptance, not a release authorization or proof that every deployed feature works. Historical M0–M7/T01–T38 and FE01–FE07 records remain unchanged.

The owner authorized continuation using existing infrastructure and renewed CLI sessions. Preserve production Cloudflare Access and all staging resources. Automated backup implementation and scheduling are deferred and outside this assignment. Existing production backup/recovery verification remains a separate, explicit owner decision before public launch; it is not silently waived by that deferral.

## Release and GitHub evidence

| Item | Observed evidence | Acceptance limit |
| --- | --- | --- |
| Main | `4dd2bc492dd46b93ba468415e740a0b30ae5171f` | Source baseline; not a public launch approval |
| Production candidate | `8fa2f881ef0d7ef2186d6d15433303cd7d4a44f1`, `release/production-private-ingress-candidate` | One commit ahead of main, zero behind at inspection |
| [PR #133](https://github.com/IsMayar/content-collector-app/pull/133) | Open, mergeable, not draft, not merged; sole open PR at inspection; no submitted reviews | Hosted acceptance and explicit owner merge approval remain required |
| Candidate scope | 11 files: production Pages/private Worker ingress, callback isolation, tests, packaging and documentation | No backend change in this candidate |
| Backend source identity | Main and candidate share backend Git tree `712b34ca28970fcc3485423b23d4734fde6cdd98` | Runtime identity and hosted behavior require separate checks |
| Candidate artifacts | The three candidate CI runs retain no downloadable artifacts | Fresh reproducible packaging and immutable artifact digests remain required |

Candidate CI evidence:

- [Ingress CI 50610343311](https://github.com/IsMayar/content-collector-app/actions/runs/50610343311): passed tests, candidate bundling, staging self-test and production self-test.
- [Security CI 50610343312](https://github.com/IsMayar/content-collector-app/actions/runs/50610343312): passed redacted Git-history secret scan and npm/Maven dependency scan. This records the scan result, not an absolute guarantee that no credential can exist.
- [Frontend CI 50610343302](https://github.com/IsMayar/content-collector-app/actions/runs/50610343302): passed TypeScript/build, lint, formatting, unit/integration regression, responsive/PWA checks, and Firefox/WebKit journeys.
- Latest backend-changing main commit is `0634cd791d4cccb10d55667dbf89ee0791a80224`. Its [Backend CI 50493566749](https://github.com/IsMayar/content-collector-app/actions/runs/50493566749) passed Java tests, restricted VPS scanner protocol, real HTTPS authentication/collection/billing, and Stripe/project-access regression. Portable Deployment and Security CI also passed on that commit. These fixtures are not the deployed production environment.

Stale unmerged branch refs do not establish missing changes. GitHub confirms operations runbook #115, backend/frontend/security phases #93/#92/#91, authenticated private ingress #107, storage/exports #131, signed staging callback #132, restricted VPS scanner #120, hosted diagnostics #127 and protected staging PWA #112 were merged; their merge commits are ancestors of current main. `ui/final-refinement` corresponds to merged PR #2. No automatic branch merges are authorized by this inventory.

## Current protected production inventory

| Component | Observed reference/configuration | Result and limitation |
| --- | --- | --- |
| Pages | Project `asanshare-production`; current deployment `0bfc6121-515d-44bb-9106-cb85aeed856f` | Deployment reports candidate SHA but `commit_dirty=true`. Source provenance is incomplete until reproduced from a reviewed clean checkout and digests recorded |
| Pages service binding | `ASANSHARE_PRODUCTION_API_WORKER` → `asanshare-production-api-worker` | Correct binding observed |
| Private Worker | Deployment `c719e422-8c45-4b02-aa67-c84845d0088d`; version `107baecf-fe11-4bba-b558-5cea0a7c650b` | Public and preview endpoints disabled; source/artifact digest acceptance remains open |
| Worker VPC | `ASANSHARE_PRODUCTION_API` → `01a292fd-3436-7ed3-ab10-dad3d725ba7a` | Production binding observed |
| API forwarding | `ASANSHARE_PRODUCTION_API_ENABLED=true` on Pages and Worker | Configuration observed; not comprehensive hosted journey acceptance |
| Email callback forwarding | `ASANSHARE_PRODUCTION_EMAIL_WEBHOOK_ENABLED=false` on Pages and Worker | Remains disabled pending protected hosted callback acceptance and approval |
| Secret inventory | Required bridge, ingress and callback secret presence inspected without values | Presence alone does not prove equality, separation or runtime use; never copy secrets into this ledger |
| Aggregate rate limit | 600 requests/60 seconds; namespace `2026122001` | Binding observed; distributed limits are not a guaranteed global cost cap |
| Per-IP rate limit | 120 requests/60 seconds; namespace `2026122002` | Binding observed; hosted throttling/provenance acceptance remains open |
| Email rate limit | 60 requests/60 seconds; namespace `2026122003` | Binding observed; hosted callback throttling acceptance remains open |
| Railway project/environment | `beeeb73b-7ffd-4f83-8733-5bb0680d40c3` / production `ff82a01f-3dc4-4d89-be7b-5db77da1aff7` | Keep all checks explicitly scoped to production; preserve staging |
| Railway API | Service `fee45e28-ea90-4008-93b6-0fa1881f649f`; deployment `4547c56b-f2d9-4ed9-8f0d-12c392449521`; SHA `4dd2bc492dd46b93ba468415e740a0b30ae5171f` | Private health observed `UP`; no public domain or TCP proxy |
| PostgreSQL | Service `3125de33-e724-4bf2-9cc0-1cce061c0ec4`; deployment `9c1eb2be-10b4-4f67-b714-1b773ce4a515`; PostgreSQL 18.7 | No public domain/TCP proxy; 35 Flyway migrations successful; application role least privilege observed |
| Database TLS | Application uses `verify-full`; actual connection observed TLS 1.3 | **Open gap:** server HBA policy still allows plaintext connections. Verified client TLS does not establish server-side TLS enforcement |
| Production tunnel | Service `753b3687-5289-47e0-9023-79befd2368d8`; deployment `2d172171-56ec-45e6-ae7c-699a49cad236` | Private service; no public domain/TCP proxy; monitored availability not yet accepted |

Production R2 buckets, credentials, CORS and runtime storage flags are reported configured in the handoff. Preserve them; their actual protected upload → quarantine → scanner/image processing → private download journey remains unverified in this acceptance run. The existing security VPS and Resend configuration likewise require current operational and delivery evidence rather than reinstallation.

## Task 4 — Monitoring and error alerts

Status: **ACTION REQUIRED**. Initial inspection did not establish enabled monitors, configured alerts or verified notification delivery. Provider health and successful deployment status are evidence of the inspected instant, not alert coverage.

- Verify existing AYAANTRIX operations notification address from provider configuration. The CLI login address alone does not establish the intended alert recipient.
- Use existing/included provider features for API/container/tunnel failures, restarts, CPU/memory, PostgreSQL disk/connections/pool pressure, Worker/Pages failures and traffic, R2 usage, email failures/quotas, VPS scanner/signature/image-worker/service health and aggregate job backlog/errors.
- Keep health and metrics private. Do not add public origins, expose Actuator/JMX or purchase monitoring services to fill gaps.
- Record supported alerts, plan restrictions, actual recipients and a controlled successful notification test. Do not manufacture an outage to test delivery.
- Cloudflare CLI access to Notifications returned HTTP 403; available credentials cannot configure or fully inspect those settings. Dashboard/manual access remains required unless appropriate authorized tooling becomes available.

No monitoring capability or notification receipt is marked passed by this document.

## Task 5 — Monthly cost assessment and spending alerts

Status: **ACTION REQUIRED**. The owner has not approved a monthly warning threshold. No suspension, termination or spending threshold is authorized by this ledger.

| Provider/service | Observed amount/plan | Cost classification and remaining evidence |
| --- | --- | --- |
| Railway project | Approximately USD 0.0859 current usage, including staging, early in the billing period | Usage-based observation; not a production-only monthly forecast. Plan/base charge, component breakdown and representative usage still needed |
| Cloudflare website | Free website plan | Fixed website-plan observation; does not prove every account product is free |
| Cloudflare Teams | Free Base, USD 0 | Current plan/base observation; verify any separate products or usage |
| Cloudflare R2 | Paid plan, USD 0 base | Storage/operations usage charges remain unverified; zero base is not zero total cost |
| Workers/Pages | Usage and any separate subscription not yet verified | Confirm included allowances and overage exposure |
| Resend | Current plan, usage, quotas and invoice unverified | Confirm base and usage charges |
| Security VPS | Existing service; current invoice unverified | Confirm fixed charge, renewal and any variable extras |
| Domain renewal | Renewal amount/date unverified | Recurring registration expense |
| Stripe | Live enablement/charges remain unapproved | Transaction fees depend on approved future live use; no real charge for acceptance |

Obtain verified bills/usage and prepare low/representative/high monthly scenarios before recommending concrete warning amounts. Present the proposed thresholds for owner approval before configuring them. Budget notifications must be described as alerts, not enforced global cost caps.

## Task 6 — WWW to canonical-domain redirection

Status: **BLOCKED ON ACCESS**. Canonical hostname is `asanshare.com`; desired redirect is `https://www.asanshare.com` → `https://asanshare.com`, preserving path and query. Cloudflare DNS and ruleset API checks returned HTTP 403. Browser automation was stopped by URL-safety restrictions, so dashboard inspection/configuration could not be completed in this run.

Before any change, inspect current WWW DNS, TLS coverage, redirect rules and Access behavior. Use the existing Cloudflare configuration, preserve staging and Access, validate representative paths/query strings and absence of loops or API bypass, then promote a tested redirect to permanent status. No redirect is claimed configured or verified here.

## Task 7 — Final production environment verification

Status: **PARTIAL EVIDENCE; ACCEPTANCE OPEN**.

- Verified configuration observations are limited to the inventory above and the named GitHub CI runs.
- Close Pages clean-source/artifact provenance and record Pages/Worker/backend digests and reviewed SHAs.
- Resolve or explicitly assess the database server plaintext-acceptance gap; preserve verified certificate validation and private networking.
- Verify active Access policy, canonical/alternate deployment host behavior, trusted ingress/client-IP provenance, cookies, CSRF, session rotation/expiration, tenant/client authorization, security headers and private/no-store caching against the hosted runtime.
- Reverify R2 privacy/CORS, actual scanning and image isolation, SSH host-key pinning/restricted transport, ClamAV health and signature freshness, storage/export failure behavior and quotas.
- Verify actual Resend sender/key scope, callback signature/timestamp/replay/duplicate/retry/sender isolation and exact callback ingress while retaining general Access protections. Keep provider delivery and both callback flags disabled until acceptance and required approval.
- Confirm sandbox/live Stripe isolation, free-plan entitlements and honest paid-feature availability without enabling live payments.
- Review privacy/terms, security VPS processing geography/disclosures, noindex/robots/sitemap/canonical metadata. Protected testing must remain noindex; indexable metadata is a separate approved release change.

## Task 8 — Rollback and incident procedures

Status: **PARTIAL DOCUMENTATION; REHEARSAL OPEN**. Current deployment references are recorded above. Follow the existing [production operations runbook](PRODUCTION_OPERATIONS_RUNBOOK.md); it is preparation, not evidence that a rollback or recovery drill has passed.

Still required:

- Identify the previous independently verified protected Pages artifact, private Worker version and compatible immutable backend image; record artifact digests and configuration dependencies.
- Validate exact provider rollback commands without executing a real rollback. Check schema/Flyway compatibility before selecting a backend target; never edit applied migrations.
- Cover frontend/Worker/backend/tunnel/authentication/callback/storage failures, security incidents and unexpected cost growth with a confirmed incident contact and escalation path.
- Preserve Access, private origins, PostgreSQL data, R2 objects and staging. Disabling forwarding on both ingress hops and disabling the Resend callback may be an emergency containment option, not a complete writer-fencing or data-recovery procedure.
- Obtain owner approval before an actual rollback, credential rotation, destructive operation or public infrastructure exposure.

No rollback, production-data restore, service suspension or credential rotation was executed for this evidence ledger.

## Final protected functional acceptance

Status: **NOT VERIFIED IN THIS PRODUCTION RUN**. CI fixtures and prior screenshots do not replace fresh hosted tests with authorized accounts and synthetic data.

| Group | Required hosted acceptance | Status |
| --- | --- | --- |
| A — Authentication | Registration/verification, login/logout, recovery/reset, validation, refresh/expiration, CSRF, failures/rate limits | Unverified |
| B — Workspaces | Creation, onboarding/settings, membership/switching, permissions and tenant isolation | Unverified |
| C — Projects/templates | All three project types, creation/editing/templates, required fields, drafts/autosave and lifecycle | Unverified |
| D — Client portal | Authorized invitations/access, submission/files, exact-version review/change/resubmission/approval and client restrictions | Unverified |
| E — Team | Invitations/acceptance, roles, removal, workspace boundaries and denied operations | Unverified |
| F — Storage/security | Signed quarantine upload/CORS, clean scan/safe fixtures, image sandbox, private promotion/downloads, expiry, cross-tenant denial, limits/quotas/failures | Unverified |
| G — Exports | Approved immutable snapshots, worker completion, authorized download/expiry and failure/cross-tenant denial | Unverified |
| H — Email | Correct production sender, authorized test-recipient deliveries, signed callbacks, replay/duplicate/retry handling and staging isolation | Unverified |
| I — Authorization/security | Unauthenticated/unauthorized and cross-tenant requests, revoked access, sessions/CSRF, spoofed ingress/IP, caching/headers/rate limits | Unverified |
| J — Plans/subscriptions | Free/Solo/Agency limits and UI, sandbox behavior, no actual charge/live enablement | Unverified |
| K — Ingress | Authorized/unauthorized Access, canonical/alternate hosts, service binding/cookies/cache and private Worker/Railway/PostgreSQL boundary | Unverified |
| L — Frontend quality | Desktop/mobile navigation, loading/empty/error states, console/links/accessibility, performance/bundle budgets | Unverified on hosted production |

No P0/P1 clearance or complete hosted defect inventory is claimed. Triage and fix genuine failures on focused branches; rerun affected checks without disabling security or hiding failures.

## Grouped manual actions and approval gates

Access/action required:

1. Provide an authorized Cloudflare route to inspect/configure Notifications, WWW DNS and redirects; current CLI scopes return 403 and browser automation is unavailable. Do not paste credentials or OTPs into chat.
2. Confirm the existing operations notification destination from provider settings and complete a controlled alert-delivery test.
3. Make authorized protected test accounts/browser access and approved test-recipient inboxes available through the supported secure workflow so hosted journeys and email receipt can be verified. Do not paste account passwords, cookies, keys or secret-bearing configuration into chat.
4. Supply access to current bills/usage where existing authenticated tools cannot retrieve them; group remaining provider/plan gaps before choosing spending warnings.

Explicit owner decisions still required before the respective action:

- Monthly spending warning thresholds, purchases/upgrades or other cost decisions.
- Production credential rotation, destructive changes, actual rollback or exposure of private infrastructure.
- Removal of an old Resend sending domain, after dependency/delivery checks; preserve staging mail configuration.
- Final PR merge, production Resend callback enablement, removal of production Access restrictions, live Stripe enablement and public launch.
- The unresolved production backup/recovery checkpoint before public launch. Automated backup work remains deferred and must not be restarted by this checklist.

Before final launch approval, present completed task evidence, current/estimated costs, monitoring/notification tests, hosted security/functional results, remaining defects, exact release/deployment IDs and digests, rollback readiness and privacy/security acceptance. No box becomes complete merely because a resource is configured or a task was attempted.

## Operational verification update - 20 December 2026

This update supersedes earlier conflicting status observations
for the specific checks listed below. All other acceptance
requirements and approval gates remain unchanged.

### Task 4 - Monitoring

- Railway production resource monitoring dashboard configured.
- API, PostgreSQL and tunnel services observed online.
- CPU, memory, network and disk usage reviewed.
- Railway threshold monitoring requires a higher plan.
- No paid upgrade authorized.
- Cloudflare notifications and controlled alert-delivery
  verification remain pending.

### Task 5 - Railway spending controls

- Railway Hobby plan retained at USD 5 monthly base.
- Owner-approved Railway monthly planning target: USD 30.
- Compute spending email warning configured at USD 20.
- Agent hard limit retained at USD 5.
- No compute shutdown limit intentionally configured.
- Actual compute hard-limit state requires confirmation.
- Spending alerts are not guaranteed global cost caps.
- Other provider costs and representative monthly forecasts
  remain pending.

### Task 6 - WWW canonical redirect

Status: PASS.

- Proxied WWW DNS record configured.
- Permanent HTTP 301 redirect to https://asanshare.com.
- HTTP and HTTPS redirect behavior verified.
- Path and query-string preservation verified.
- Production and staging root Access protection retained.

### Task 7 - PostgreSQL security hardening

Status: Runtime verification PASS; redeployment persistence open.

- PostgreSQL 18.7 with SSL enabled.
- Minimum TLS protocol: TLS 1.2.
- Remote encrypted connections require SCRAM-SHA-256.
- Remote unencrypted connections explicitly rejected.
- Existing local and loopback authentication preserved.
- HBA configuration validation passed.
- Configuration reloaded without database restart.
- Fresh encrypted connection succeeded using TLS 1.3.
- Fresh unencrypted connection explicitly rejected.
- Live verify-full certificate and hostname validation passed.
- Negotiated cipher: TLS_AES_256_GCM_SHA384.
- Application and backup roles have restricted privileges.
- Server certificate expires 19 March 2029.
- Root CA certificate expires 17 December 2036.
- Certificate trust chain and 30-day validity checks passed.
- Production API returned HTTP 200 with status UP.
- Readiness endpoint returned expected HTTP 403.
- Separate readiness probes are intentionally disabled.
- No production service restart or redeployment performed.

Outstanding:

- Verify HBA persistence during an approved redeployment.
- Complete detailed database privilege review.
- Verify security VPS, ClamAV and sandboxed image processing.
- Complete protected hosted functional acceptance.
- Automated backups remain deferred.
- Public launch and final PR merge require owner approval.

## Production secure processing verification - 21 December 2026

- Administrator SSH access restored using the existing credential.
- VPS ClamAV 1.5.5 and FreshClam operational.
- Scanner and image sockets active with restricted permissions.
- All seven live restricted-account tests passed.
- Clean scanning, EICAR detection and invalid input rejection passed.
- Sandboxed image conversion, expected dimensions and PNG CRC checks passed.
- No leftover image worker container observed.
- Three deployed Python broker checksums match repository source.
- Systemd configured to accept expected infected verdict exit code 1.
- EICAR retest returned INFECTED with exit code 1.
- No new failed unit observed from that EICAR retest.
- Historical failed units preserved; previous signal termination remains open.
- Production Java process runs as UID/GID 10001.
- Both runtime SSH credential files are owned by UID/GID 10001 with mode 0600.
- Actual production SSH transport uses port 22.
- Host-key-verified SSH probe as application identity passed.
- Railway-to-VPS synthetic clean scan as application identity passed.
- Production API health remains UP.
- No production Railway variable changes or redeployment required.

Hosted Java-driven upload, quarantine, scanning, image processing,
private promotion and download acceptance remain open.
Full-size workload and privacy/data-processing acceptance remain open.
Automated backups remain deferred. Final merge and public launch
require explicit owner approval.

## Hosted monitoring and functional verification - 21 December 2026

- Operator reported successful hosted functional workflow testing.
- Cloudflare tunnel health and Universal SSL alerts configured.
- Both controlled test notification emails received.
- No production interruption or DNS change required.
- Automated backups remain deferred.
- Final merge and public launch remain subject to approval.

## Free-only launch scope - 21 December 2026

Owner selected Option A. Free is the only plan available at launch; Solo and
Agency display Coming soon. Production frontend builds default to paid plan
selection and checkout UI disabled. Existing sandbox tests retain paid-flow
coverage; future live activation needs separate approval and an explicit
`VITE_PAID_PLANS_ENABLED=true` frontend build alongside verified backend billing
configuration. Do not enable production Stripe billing or change sandbox data.

The frontend setting is not an authorization boundary: verify production
`BILLING_ENABLED=false`, `BILLING_LIVE_ACTIVATION=false` and
`BILLING_WORKER_ENABLED=false` before launch. Verify the deployed pricing and
workspace billing screens and server-side denial of paid checkout. CI, deployment,
backup recovery and public-launch approval remain separate gates.
