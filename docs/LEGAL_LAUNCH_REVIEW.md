# AsanShare legal launch review — 21 December 2026

Status: OWNER-APPROVED TEXT, PRELAUNCH. On 21 December 2026 the owner
approved the current Privacy Policy and Terms of Service text. Worldwide
availability and Free-only launch remain intended. This approval does not
establish legal compliance, set an effective date, authorize public onboarding,
or waive the outstanding launch safeguards.

The approved text is in `frontend/src/features/public/legalContent.ts`;
the protected Privacy Policy and Terms of Service routes identify the owner
approval and state that the effective date will be confirmed before launch. No business registration, new subscription, or live billing
activation is authorized.

## Confirmed information

- Operator: AYAANTRIX Technologies LLC, Texas, United States.
- Owner-supplied public business mailing address: 1100 E Oltorf St,
  Austin, TX 78704, United States.
- Owner confirmed no selling of personal information and no targeted
  advertising. Verify actual tracking and provider processing before publication.
- Owner approved the 13+ launch eligibility rule on 21 December 2026, without
  a blanket 18+ requirement. Exclude under-13s and users requiring unavailable
  authorization or safeguards. Production registration and client access now
  require self-attestation; age responses are screened locally, not stored in the
  database. This is not age verification or verified parental consent.
  Existing accounts are not retroactively verified. CI and hosted verification
  remain required before public launch.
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

## Outstanding review before public launch

1. Confirm the contact inboxes receive privacy and security requests and
   that a responsible operator handles them; the mailing address is supplied.
2. The narrow eligibility rule is approved. Confirm restricted sensitive data,
   content ownership, no involuntary paid conversion and Texas-law clause
   with mandatory local-rights exception. Assess whether children are likely
   to access the service, applicable child privacy rules, and what age gating
   or guardian authorization is required for registration and client access.
   Do not collect unnecessary birth dates or claim a parental consent
   mechanism exists. If verified consent is required, do not collect personal
   data from the affected child before obtaining it or use an approved
   exclusion. Verify actual cookies, advertising/tracking and AI feature
   state against the owner's confirmed privacy commitments.
3. Set and verify retention periods or specific criteria for accounts,
   projects, logs, delivery records and recovery copies; establish an actual
   rights/deletion request handling process and confirm project/workspace
   deletion behavior. A backup deferral is not a compliance or recovery waiver.
4. Before worldwide onboarding, assess which jurisdictions' privacy/consumer
   rules apply, verify provider/subprocessor processing locations, data
   processing agreements, transfers and required safeguards/representatives,
   and sanctions/export-control limitations (including applicable exceptions).
   Assess each launch market before offering service there; do not assume
   Free service or a policy clause creates an exemption. Do not claim GDPR,
   UK GDPR or other legal compliance based only on policy text.
5. Review with qualified counsel where appropriate; approve effective date,
   and verify registration surfaces the terms and privacy links with an
   appropriate acceptance mechanism. Text approval was recorded on 21 December
   2026; the effective date and public launch remain pending. Keep Cloudflare
   Access and noindex until the separate launch authorization and safeguards.

Reference materials (for review, not a compliance certification):
- European Commission: https://commission.europa.eu/law/law-topic/data-protection/information-individuals_en
- ICO: https://ico.org.uk/for-organisations/advice-for-small-organisations/privacy-notices-and-cookies/how-to-write-a-privacy-notice-and-what-goes-in-it/
- European Commission international transfers: https://commission.europa.eu/law/law-topic/data-protection/international-dimension-data-protection/standard-contractual-clauses-scc_en
- FTC: https://consumer.ftc.gov/business-guidance/privacy-security
- FTC children: https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions
- ICO children: https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/introduction-to-the-childrens-code
- OFAC licenses: https://ofac.treasury.gov/faqs/74/
