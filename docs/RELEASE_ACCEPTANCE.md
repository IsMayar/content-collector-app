# Phase 6 — release candidate acceptance

This file is a release trigger, not evidence of a completed release. A reviewed change to this file triggers the existing full frontend, backend, portable deployment, preflight, PowerShell and security workflows on the PR and merged main commit. Backend CI also runs for frontend changes because the real HTTPS journeys consume frontend source. No tests are replaced by this checklist.

## Repository acceptance

Require successful results for the exact reviewed candidate, and repeat verification on the actual merged commit. A skipped, missing, canceled or failed required job is not a pass. Do not merge on stale results or bypass branch protections. Record URLs and exact SHAs outside this trigger file so recording evidence does not continuously rerun the workflows.

| Workflow | Required jobs/evidence |
| --- | --- |
| Frontend CI | Locked dependencies, TypeScript, production build/bundle budgets, lint, formatting, unit regression; Edge desktop/tablet/phone, production PWA and Firefox/WebKit public/authenticated/accessibility regression |
| Backend CI | Java 21 full verification, Stripe/project-access regression, real HTTPS authentication, collection and billing browser journeys with isolated test services |
| Portable Deployment CI | Non-root Java container and encrypted database/object backup recovery drill |
| Production Preflight CI | Offline HTTPS checker unit tests, including private/draft noindex rules |
| Security CI | Dependency vulnerability and redacted Git history secret scans |
| PowerShell script syntax | Windows PowerShell parsing of the two covered backend scripts |

Browser fixture tests are not live provider tests; device emulation is not actual hardware. PWA production tests check public-only caching and source mock exclusion, not absence of every conceivable hardcoded value. Existing isolated load tests and bundle budgets are not hosted performance measurements.

## Hosted acceptance (all pending until independently evidenced)

- Provision and verify Phase 4/5 services using PORTABLE_DEPLOYMENT.md and PRODUCTION_INTEGRATION.md. Secure image processor and ClamAV, private ingress, stable keys and one replica are required; no insecure workaround.
- Validate immutable build identity, clean migrations and a restored populated database, provider-independent encrypted backups and automated external backup schedule. Measure recovery time and data-loss window.
- Use the public HTTPS preflight on the approved origin. Serve public route HTML and private/noindex SPA shell, with X-Robots-Tag noindex on private and draft policy routes. Verify no sensitive caches or API fallback HTML. Approve final legal/privacy/terms text separately before indexing or public launch.
- With controlled staging accounts on actual desktop, tablet, Android and iOS, exercise registration, verification/recovery, session refresh/logout, workspace roles, project lifecycle, contact/invitation recovery, uploads/scanning, review/comments, reminders, exports, deletion and cross-tenant denial. Verify actual PWA installation/offline behavior and accessibility with assistive technology.
- Validate Free/Solo/Agency prices, storage, projects, unlimited contacts and Agency seats, downgrade data preservation, operational abuse limits and authorization. Keep sandbox billing separate from live billing; verify provider reconciliation and renewal without modifying the existing test schedule. Live activation needs separate approval.
- Measure hosted Core Web Vitals, concurrent tenant response latency, error rates, DB pool/query plans, worker queue age, storage limits and provider cost. Record test workload and agree on thresholds before accepting traffic; never load-test production without approval.
- Verify private monitoring and alerts, incident contacts, provider budgets, secret rollover, backup restore and rollback rehearsal. Perform independent security review and resolve findings.
- Record final approver, verified Git SHA, immutable artifact digest, deployment ID, environment, dates and evidence. Do not expose tokens, customer data, credentials, signed URLs or webhook bodies. Approve launch explicitly before DNS/public onboarding/live billing.

No live deployment, real-device testing, live provider actions or production launch is asserted by this repository change.

## Phase 7C performance evidence

Require the resource baseline and private attachment queue regression described in PHASE_7A_RESOURCE_BASELINE.md and PHASE_7C_VALIDATION.md. Full repository CI is necessary but not evidence of hosted memory, throughput or cost. Phase 7B remains a launch blocker until secure processing is demonstrated on the selected topology; no additional VPS has been approved.

## Phase 8.1 configuration evidence

See PHASE_8_1_DEPLOYMENT.md. Frontend CI must validate the opt-in disconnected Pages staging artifact and fail-closed API response tests. The Railway variable inventory deliberately does not boot a production service until the required values and dependencies are proven. Connected ingress, protected hosted staging, production keys and secure file processing remain unverified external gates; no public deployment or additional paid service is authorized.

## Phase 8.1B — optional original-only image mode

See PHASE_8_1B_ORIGINAL_ONLY.md. Require the existing full release suite plus the original-only quarantine, exact download, missing scanner, invalid input and default sandbox tests. No change to the default deployment mode. Hosted private ClamAV with current signatures, isolated access, file-limit tests, export and browser acceptance are required before opting in. This mode does not create metadata-stripped working images or thumbnails; obtain approval for that temporary product limitation before activation. No scanner bypass or direct public storage.

## Portable Maven bootstrap reliability

The Docker build uses the same Maven 3.9.16 release as the checked-in wrapper, with an independently pinned official Apache SHA-512 for the tar.gz distribution. The bootstrap checks wrapper version agreement, tries Maven Central then the official Apache archive with bounded HTTPS download attempts, and fails closed on checksum mismatch. No dependencies, tests, Java base image selection or non-root runtime are changed. Update the version and checksum together with future wrapper upgrades; verify the digest against the official Apache release. CI exercises the fallback and checksum-failure path before the real container build.

## Phase 8.3 public-route regression gate

- Before staging redeployment, run the full repository acceptance workflows and verify the disconnected production browser tests for public paths with and without trailing slashes. Session failures on private routes must retain an accessible main landmark without relaxing authorization. Recheck the actual hosted public pages after deployment; isolated PWA tests and simulated API outages do not replace hosted PWA or provider quota-failure acceptance.

## Final candidate CI verification - 21 December 2026

Trigger full release-candidate verification. This is not launch approval.

Free-only release: verify disabled paid-plan selection in the production build,
while preserving isolated sandbox billing regression. Live billing remains off.
