# AsanShare legal launch review — 21 December 2026

Status: DRAFT. Owner selected worldwide availability and Free-only launch.
Do not publish as final or remove the protected environment until the owner
approves the text and the applicable launch requirements are satisfied.

The editable draft is in `frontend/src/features/public/legalContent.ts`;
the existing Privacy Policy and Terms of Service routes still display the
draft notice. No business registration, new subscription, or live billing
activation is authorized.

## Confirmed information

- Operator: AYAANTRIX Technologies LLC, Texas, United States.
- Product: AsanShare; canonical website https://asanshare.com.
- Privacy/legal: contact@ayaantrix.com; technical/security: tech@ayaantrix.com;
  billing: billing@ayaantrix.com (future paid plans).
- Production API/database hosted in the US; security-processing VPS in London.
  Cloudflare provides ingress and private R2 storage; Resend provides
  transactional mail. Verify all provider processing locations and contracts.
- Owner confirmed the Free-only route, and the running production Java
  process environment reported BILLING_MODE=SANDBOX, BILLING_ENABLED=false,
  BILLING_LIVE_ACTIVATION=false, BILLING_WORKER_ENABLED=false.
- Source supports project deletion through a durable asynchronous worker and
  workspace deletion requests; it does not establish instant account erasure.
  InteractionRetention schedules a 90-day raw interaction purge. Confirm
  actual hosted operation and the remaining category-specific retention periods.

## Owner review before removing the draft notice

1. Supply the public business mailing address; confirm the contact inboxes
   receive privacy and security requests and that a responsible operator
   handles them.
2. Confirm the proposed adults-only eligibility (18+), restricted sensitive
   data, user content ownership, no involuntary paid conversion and Texas-law
   clause with mandatory local-rights exception. Confirm the business does not
   sell personal data or use it for targeted advertising before stating that
   in the final policy; verify actual cookies, tracking and AI feature flags.
3. Set and verify retention periods or specific criteria for accounts,
   projects, logs, delivery records and recovery copies; establish an actual
   rights/deletion request handling process and confirm project/workspace
   deletion behavior. A backup deferral is not a compliance or recovery waiver.
4. Before worldwide onboarding, assess which jurisdictions' privacy/consumer
   rules apply, verify provider/subprocessor processing locations, data
   processing agreements, transfers and required safeguards/representatives,
   and any territorial or export-control limitations. Do not claim GDPR,
   UK GDPR or other legal compliance based only on policy text.
5. Review with qualified counsel where appropriate; approve effective date,
   policy text and terms, and verify registration surfaces the terms and
   privacy links with an appropriate acceptance mechanism. Keep the draft
   notice until approval. No launch authorization is implied.

Reference materials (for review, not a compliance certification):
- European Commission: https://commission.europa.eu/law/law-topic/data-protection/information-individuals_en
- ICO: https://ico.org.uk/for-organisations/advice-for-small-organisations/privacy-notices-and-cookies/how-to-write-a-privacy-notice-and-what-goes-in-it/
- European Commission international transfers: https://commission.europa.eu/law/law-topic/data-protection/international-dimension-data-protection/standard-contractual-clauses-scc_en
- FTC: https://consumer.ftc.gov/business-guidance/privacy-security
