# Production ingress candidate (not a deployment)
 
Production uses a new, isolated Pages project, a private Worker with public routes,
workers.dev and previews disabled, and a VPC Service bound only to the production
API through a distinct Cloudflare Tunnel. Do not connect production to staging
or modify the staging Access policy. No public Railway domain or TCP proxy.
The backend is pinned to the reviewed commit. This edge candidate has no provider
credentials, deploy command or active configuration.

## Build
- With Node 24 and a clean reviewed checkout, install locked dependencies in
  frontend and deploy/cloudflare/access-probe.
- Build frontend with blank VITE_PUBLIC_ORIGIN for the initial noindex candidate.
- Run node deploy/cloudflare/prepare-production.mjs from repo root. Output:
  frontend/dist with canonical-host guard, assets, _worker.js, _routes.json.
- node deploy/cloudflare/access-probe/build-candidates.mjs produces production-private-worker.mjs
  and production-pages-worker.mjs with SHA-256 digests in its printed output directory.
  Do not publish the staging worker files as production.
- CI must pass, record the exact reviewed Git SHA and artifact digests. Verify
  actual Cloudflare runtime, including cookie handling and service binding IP
  provenance; local mocked requests do not establish hosted security.

## Bindings (isolated production only)
- Pages: ASANSHARE_PRODUCTION_API_WORKER (service binding to the production private Worker),
  ASANSHARE_PRODUCTION_BRIDGE_TOKEN (distinct 32-byte canonical base64 secret).
- Private Worker: ASANSHARE_PRODUCTION_API (single dedicated HTTP VPC Service),
  ASANSHARE_PRODUCTION_BRIDGE_TOKEN and ASANSHARE_PRODUCTION_INGRESS_TOKEN (different
  32-byte canonical base64 secrets; ingress must match backend PRODUCTION_INGRESS_TOKEN).
  Configure ASANSHARE_PRODUCTION_AGGREGATE_LIMIT and ASANSHARE_PRODUCTION_IP_LIMIT as distinct
  rate limiter namespaces; ASANSHARE_PRODUCTION_EMAIL_LIMIT is separate from both.
  Distributed rate limit bindings are not a global cost cap.
- Both hops: ASANSHARE_PRODUCTION_API_ENABLED defaults to false; only explicitly
  enable once private routing and hosted negative tests pass.
- Both hops: ASANSHARE_PRODUCTION_EMAIL_WEBHOOK_ENABLED defaults to false;
  ASANSHARE_PRODUCTION_EMAIL_WEBHOOK_SECRET must match backend EMAIL_WEBHOOK_SECRET.
  No cookies from Resend; signature, timestamp, raw body and sender checked at each hop.
  Valid signed events from other senders are acknowledged without forwarding.
  Keep Resend endpoint disabled until signature and hosted routing acceptance.
  Stripe webhook deliberately blocked; billing disabled.

## Acceptance before opening public traffic
- Verify no public origin, database or direct Worker route. Verify canonical host
  only, blocked alternates and non-API routes, no spoofable ingress credentials or IP,
  correct response cookie flags and no-store, private API and login/client scope.
- Verify a protected acceptance route or named testers with production Access in
  place; do not make account registration public until email/R2/scanner/export
  and end-to-end authorization/tenant separation are tested.
- Verify signed production callback with synthetic tests, no staging event
  dispatch, rate limit & retries, and no secret exposure. Separate secret rotation
  is recommended before enabling a repurposed staging callback.
- Confirm backups/recovery drill, privacy disclosure, budget and billing continuity.
  Keep search indexing disabled until a separately reviewed canonical metadata rollout.
- Rollback: disable forwarding on both hops and the Resend endpoint; retain backend
  privately, preserve data, do not change staging.
