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
- Owner superseded the former 13+ age-screen decision on 21 December 2026.
  Registration and client access will use a general lawful-use and Terms of
  Service confirmation, without asking for age or blocking by numerical age.
  The service remains business-oriented; do not intentionally onboard children
  where required authorization or safeguards are unavailable. The backend
  confirmation is not age verification or verified parental consent.
  CI, hosted verification and applicable market assessment remain required.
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
2. The simplified terms acceptance is approved. Confirm restricted sensitive data,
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

## Child privacy safeguards — owner decision 21 December 2026

The owner removed the age screen, numerical age block and teen-specific notice
from the registration and client user experience in favor of general terms
acceptance. The existing API confirmation remains required in production
for compatibility, but does not transmit an age, verify age or verify parental
permission. The obsolete session denial marker is no longer read or written.
Apply appropriate high-privacy defaults to all users, assess the actual
audience and launch jurisdictions, and retain the child privacy response
procedure. Do not assume removal of the age screen authorizes unrestricted
child onboarding. This change must pass CI and hosted acceptance before use;
it does not authorize removing Access.

### Remaining operational controls

| Risk | Proposed mitigation / evidence needed |
| --- | --- |
| Under-13 personal data discovered | Restrict access and processing, investigate safely, handle deletion and required notice/consent under applicable law. Assign a privacy response owner; do not ask a child to submit identity documents. |
| Teen requiring verified authorization | Stop onboarding in the affected market until a lawful, proportionate guardian authorization/age assurance process exists. The current terms self-attestation cannot verify this. |
| Workspace invites before eligibility | Review invitation email, recipient data collection, and workspace-owner authorization, including where a recipient is known to be a child. Do not treat an invitation as guardian consent. |
| Previously registered users | Existing accounts are not age-verified. Establish a safe process for eligibility complaints and restrictions. |
| Sensitive files and personal data | Minimize requested content, preserve private access and malware scanning; assess visibility, exports, comments, and membership with child users in mind. |
| Analytics and profiling | Confirm existing runtime telemetry, tracking, and interaction retention; keep targeted advertising, optional AI and paid features disabled. Assess whether any optional processing should be off by default for everyone. |
| Privacy/deletion requests | Designate a person to monitor contact@ayaantrix.com; verify identity proportionately, restrict unauthorized disclosure, document and respond to requests, including parent/guardian requests, within applicable deadlines. |
| International transfers | Confirm provider DPA applicability, subprocessors and safeguards, including AlphaVPS signed DPA; assess each intended launch market and applicable trade restrictions. |

This is a preliminary child-risk assessment, not a completed DPIA or compliance
certification. The operator must assess applicable child privacy and consumer
laws, authorization requirements, age assurance proportional to risk, privacy
defaults and data retention before offering registration in a market. Do not
enable unrestricted international onboarding until these decisions and evidence
are recorded. No universal age-based entitlement to use the service is established.

The owner reported submitting the AlphaVPS DPA support ticket; the signed agreement and account-level review remain pending.

Provider agreements for account-level review:
- https://www.cloudflare.com/cloudflare-customer-dpa/
- https://railway.com/legal/dpa
- https://resend.com/security/gdpr/
- https://alphavps.com/compliance/ (request signed DPA through support)

Regulator guidance for assessment:
- https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions
- https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/code-standards/
- https://commission.europa.eu/law/law-topic/data-protection/information-business-and-organisations/legal-grounds-processing-data/are-there-any-specific-safeguards-data-about-children_en
