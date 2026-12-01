# Branch reconciliation — 30 November 2026

Base inspected: origin/main 68ef4449a257602fb9e79974d2e5c61600093784. Integration branch: codex/mvp-integration-completion. This ledger records code/history reconciliation, not release acceptance.

| Branch/PR | Disposition and evidence |
| --- | --- |
| feature/project-deletion-request / #45 | Integrated locally, then completed with V32 durable purge and scoped access/storage cleanup. V31 alone retained files/history. |
| feature/branding-and-frontend-cleanup / #40 | Integrated locally. Retained new live invitation-logo checks; resolved duplicate implementations in favor of established authorPhoto/actorPhoto/workspaceLogo contracts and current layouts. |
| codex/stripe-production-readiness / #19 | Integrated locally. Live mode remains explicitly disabled; no real provider changes. |
| feature/branding-ui-cleanup / #41 | Superseded by integrated #40 and main #43. Its alternate image field names would break existing contracts. Kept its useful client-comment privacy regression using the established field name. Its activity filtering can turn a nonempty server page into a misleading empty page, so it is not adopted. Backend history remains intact. |
| fix/paid-plan-until-renewal / #29 | Superseded by main #31 and current policy. Comparing PlanEntitlements.admissionPlan and BillingService shows identical functional paid-period behavior; residual differences include older seat-summary DTOs, wording and obsolete migration expectations. Existing renewal tests retain current-plan admission and live membership coverage. |
| fix/billing-format-ci-20261123 | Equivalent formatting fix is recorded on main e6685e4; full CI formatting normalized in this integration. |
| fix/billing-future-period-access-20261125 | Equivalent behavior/test on main 955ee97 and later provider test-clock diagnosis. |
| fix/billing-past-due-plan-actions-20261123 | Equivalent main 289553c, followed by current overdue/plan rules. |
| fix/billing-plan-action-labels-20261123 | Equivalent main a4ca994. |
| fix/project-creation-readonly-ui-20261123 | Equivalent main 52c069e; preserves authoritative canWrite checks. |
| fix/projects-readonly-duplicate-notice-20261123 | Equivalent main befce1a. |
| fix/signup-direct-email-verification-20261123 | Equivalent main a9827ba. |
| fix/start-dev-backend-with-stripe-secret | Squash integration on main 8cb3e19 (#18). |
| fix/stripe-cancel-at-period-end-20261123 | Equivalent main b399c41. |
| fix/stripe-diagnostic-auto-cli-secret | Squash integration main 21ed2d7 (#17). |
| fix/stripe-diagnostic-powershell-parser | Squash integration main 0642cc6 (#16). |
| fix/stripe-webhook-error-diagnostics | Squash integration main 450e731 (#15). |
| fix/wizard-seed-primary-contact | Equivalent main 385e126 plus newer #39; retained and now usable in real publish/invite flow. |
| test/export-download-readonly-boundaries | Equivalent main 8ea8de1. |
| test/stripe-final-lifecycle-regressions-20261125 | Equivalent main 7090190 and later final verification documentation. |
| test/stripe-webhook-persistence-retry | Equivalent main 334179f. |
| ui/client-access-recovery-refresh-20261118 | Current main #35/#39 supersedes old recovery UI. Its public request-link heading expectation and generic recovery behavior are retained in current tests. |
| ui/final-refinement | Superseded by later focused main UI PRs #21–#44. React-only repeater uid stripping and its explanatory comment are present. Temporary formatting workflow is obsolete and not reintroduced. |

Other fetched remote branches are ancestors of the integration branch or main. No branch is force-pushed, deleted or blindly merged. PR closures/merge disposition must be updated only after the final integrated checks pass. Ancestry differences from squash commits do not imply missing required functionality.

PR-number correction: a fresh GitHub open-PR inventory confirms #40 is feature/branding-and-frontend-cleanup (27bba6e), while #41 is feature/branding-ui-cleanup (e2f7451). Earlier integration notes transposed their numbers. The actual merged branch is #40; #41 is the duplicate accounted for above. Direct comparison confirms #41 reintroduces authorImage/actorImage/Message.logo names, the controller-only invitation lookup lacking the retained service's subscription/email checks, and older billing polling. Its useful privacy/hidden-usage assertions are preserved using the current contracts.
