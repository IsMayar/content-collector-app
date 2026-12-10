# AsanShare branding

Product display name: AsanShare, by AYAANTRIX Technologies LLC. Intended production domain: asanshare.com, subject to registration, DNS and HTTPS verification. No domain ownership, provider configuration or live deployment is asserted by this commit.

Customer-facing branding, metadata, account email subjects and install/offline identity are updated. The existing navy/cyan palette is retained. Existing PWA ID, asset paths, cache namespace prefix, API routes, database names and schema, package names, session cookies, key material and Stripe identifiers are deliberately preserved. The public asset cache version is incremented to refresh installed branding without caching private content.

Configure APP_BASE_URL and VITE_PUBLIC_ORIGIN only after verifying the actual HTTPS origin; verify sender domains and webhook URLs separately. Do not hardcode a production URL in local builds. Drain/reconcile any pending old-brand account-delivery jobs before changing provider email payloads; retain stable idempotency IDs and never blindly resend uncertain deliveries. Stripe product display names and customer-facing sender addresses are provider-side changes requiring access. Existing legal outlines remain drafts. Run the full release acceptance suite before deployment.
