# Initial private staging gate

This profile is deliberately restricted to synthetic connectivity and migration verification. Use only SPRING_PROFILES_ACTIVE=staging (never combine with production/dev/test). The staging guard requires the exact staging.asanshare.com HTTPS origin, secure cookies, single-instance sessions, authenticated ingress and database/JWT/delivery-key configuration. The same authenticated ingress filter is registered in both staging and production; production launch validation is unchanged.

Keep all provider calls, storage, delivery, export, reminder, deletion, reconciliation, digest, billing, SMS and AI workers disabled. Billing must remain SANDBOX and disabled. The production-named ingress variables are intentionally reused for compatibility. Do not activate public forwarding or deploy without reviewing the private tunnel and backup gates.

This initial profile intentionally rejects enabling integrations. Later sandbox integration stages require reviewed changes and tests, not bypassing this guard or selecting a different profile. No customer data may be sent to the London VPS until privacy review is complete. A passing CI run is not hosted acceptance.
