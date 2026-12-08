# Production security — phase 1

The production profile is opt-in: set SPRING_PROFILES_ACTIVE=production only for an actual launch environment. It rejects insecure session cookies, development/test profiles and development inbox, non-HTTPS/non-public-looking application and public storage origins, missing auth/email configuration, disabled core delivery/storage/export/reminder/deletion workers, unsafe forwarded-header configuration and sandbox billing if billing is enabled. Existing billing and provider validators still apply. The guard checks configuration, not provider connectivity, ownership of a hostname or deployment topology.

## Session and ingress boundary

The CSRF token currently uses an HTTP servlet session; JWT and client refresh sessions already use persistent application data. Run exactly one backend replica for the initial release and explicitly set PRODUCTION_SESSION_MODE=single-instance. This is an operator attestation, not discovery of replicas. Do not scale until shared CSRF session storage or verified routing, restart behavior and cross-replica tests are complete. Session loss may require a fresh CSRF bootstrap.

Keep server.forward-headers-strategy=none. The application must not trust arbitrary forwarded headers; public-IP rate limits can therefore see the ingress address. Apply independent per-client and volumetric rate limits at the trusted ingress, sanitize forwarded headers, restrict direct backend access to the ingress network, and test client attribution before accepting multi-tenant traffic. Do not simply enable framework forwarding. Serve same-origin /api and preserve raw webhook bytes, cookies, Authorization and request IDs. Never cache authenticated API responses.

The nginx frontend-security-headers.conf is a reference include for HTTPS static frontend routes. Apply equivalent headers at the actual hosting provider; do not apply the static frame policy indiscriminately to backend status embeds. Configure HSTS on API responses at the HTTPS ingress as well. Baseline CSP does not claim complete XSS mitigation; test and tighten script/style/connect sources using the actual frontend, API and signed storage origins. Do not add includeSubDomains/preload until all subdomains are confirmed HTTPS-ready.

## Security CI

Security CI runs on pull requests, main, weekly and manual dispatch. OSV-Scanner checks npm and Maven manifests/lockfiles; Gitleaks scans Git history with redacted output and prints only rule/file/line/commit coordinates from its temporary report. The first hosted scan identified three findings. Historical source inspection confirmed two generated RSA PEM delimiter expressions and one cookie-attribute assertion, not committed credentials. Only those exact historical commit/file/rule/line fingerprints are excluded in .gitleaksignore; new occurrences and all other findings still fail the scan. The documented external Stripe CLI secret revocation remains a separate requirement. Real findings or scanner errors must be triaged, not suppressed or reported as success. Document any verified false positive at its exact historical fingerprint, not by broad path or rule. Rotate any real exposed credential before further deployment; do not paste secret values into issues or logs. Dependabot proposes updates; review each change with normal CI. Require both security checks through repository rules once their first runs are verified. External scanners do not replace penetration testing or image/runtime patching.

## Still required

- Configure the real ingress and verify response headers, TLS, secure cookies, rate limits, and authenticated no-cache behavior.
- Confirm actual Stripe CLI secret revocation and production key lifecycle. Current single-key encrypted delivery rotation remains a separate migration/operational task.
- Perform hosted end-to-end, independent security and recovery tests. Do not enable LIVE billing until approved provider resources are provisioned.
- Validate the production profile in staging-like infrastructure using isolated credentials; keep live services off until approved. Local tests use the existing test/dev profiles.
