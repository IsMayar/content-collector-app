# Phase 5 — production service integration

Status: repository preparation. No external service provisioned, paid plan purchased, production billing activated or DNS changed. Phase 4 repository tests are complete; its hosted acceptance gates remain open.

## Ordered launch gates

1. Provision an isolated staging environment and review the hosting boundary first. Cloudflare Pages is the selected frontend; use frontend directory, Node 24.3.0, npm ci followed by npm run build, output dist. Set VITE_API_BASE_URL=/api/v1/ and the approved public VITE_PUBLIC_ORIGIN only when ready for indexing. VITE_* values are public. Do not apply a global no-store policy to the public offline precache assets or static frame-denial policy to backend approved embeds.
2. Railway backend is conditional on secure execution of the existing Docker-isolated image processor and private ClamAV. Review actual runtime restrictions before provisioning the application. Never give the public app a privileged Docker socket or disable scanning to meet a hosting target. If incompatible, use a separately reviewed secure worker architecture or another Docker-capable backend host. Keep one backend replica, stable signing and encryption material and no public direct backend access.
3. PostgreSQL must use a standard JDBC URL, verified TLS, explicit username/password, normal Flyway validation, isolated staging database and recoverable pre-migration backups. Keep SERVER_PORT aligned with the listener. Health endpoint is private to the platform/ingress. Do not copy a production database or live credentials to a test environment.
4. Configure Cloudflare R2 staging and private buckets, scoped credentials, S3_REGION and S3_ENDPOINT/S3_PUBLIC_ENDPOINT using the verified endpoint, and CORS for the exact frontend origin. Test actual signed PUT/GET, metadata, checksums, expiry, scan/quarantine, canonical promotion, authorization, deletion, export and backup metadata recovery. Never expose bucket contents publicly.
5. Configure Resend verified sender identity, account delivery and reminder worker flags, API credentials and signed email webhook on /api/v1/webhooks/email. Verify real delivery to controlled staging addresses, bounce handling and unknown outcome reconciliation. Do not send to real customers during tests. Follow ACCOUNT_DELIVERY_OPERATIONS.md.
6. Stripe remains disabled or sandbox in staging. Use separate database and distinct test webhook resources. Production guard requires explicitly activated LIVE mode if billing is enabled; never weaken the guard for staging. For staging-like infrastructure with sandbox billing, use a dedicated non-dev/non-test staging configuration with equivalent reviewed security controls; separately verify the production profile with billing disabled before enabling live billing. Follow STRIPE_PRODUCTION_READINESS.md, including exact plan prices, portal configuration, provider API version, revocation of exposed CLI secret and independent live activation approval.
7. Configure same-origin HTTPS /api routing, with no redirect, exact trusted ingress forwarding, raw webhook bodies, preserved headers/cookies and cache bypass. Validate the private upstream and independent rate limiting. Use the nginx reference includes and PRODUCTION_SECURITY.md; Pages static hosting alone does not implement this trusted proxy. Do not publish a catch-all route that serves SPA HTML on API failures.
8. Establish independent encrypted backup host, real write fence, retention, schedule/alerts and hosted restore rehearsal using PORTABLE_DEPLOYMENT.md. Record measured RPO/RTO, evidence and migration/rollback outcome. The local CI drill is not evidence of live R2/PostgreSQL recovery.

## Public HTTPS preflight

From a trusted operator machine, run:

    python3 deploy/verify/https_preflight.py https://YOUR-APP-HOST

Use python on Windows if python3 is unavailable. Replace the placeholder with your actual approved HTTPS origin. This read-only check verifies TLS trust (no insecure bypass), public SPA routes, HSTS, static security headers, same-origin CSRF JSON and secure host-only session cookie, anonymous access denial and API cache policy. It never logs response bodies or tokens, never follows redirects and never performs payments, uploads, registration or other writes. The CSRF GET can establish an ephemeral anonymous session. API no-store must be preserved. A failing check blocks acceptance; do not weaken the checker or security to satisfy it.

Run the deterministic unit tests locally with python3 -B -m unittest discover -s deploy/verify -v. CI runs these offline. These tests validate checker logic only. Actual hosted authenticated journeys, file operations, live provider configuration, independent restore, trusted client IP attribution and security review remain separate required evidence.

## Evidence and approvals

For every gate record the environment, reviewed Git SHA, artifact digest, date, outcome, safe request IDs and responsible approver in a restricted operational record. Never record raw tokens, customer content, cookies, keys or signed URLs in Git or CI logs. Keep staging and production credentials, domains, data and webhook endpoints separate. Release only an immutable tested artifact. Do not activate live billing, DNS cutover or public onboarding until approved. Phase 6 is final production acceptance, not a substitute for these integration gates.
