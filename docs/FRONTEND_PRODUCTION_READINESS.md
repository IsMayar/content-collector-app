# Frontend production refinement — Phase 2

This batch preserves paid-plan intent through signup, verification, sign-in and workspace creation; it never changes entitlement or automatically starts checkout. Only a short-lived, non-sensitive plan enum is stored locally after successful registration, and it is consumed on successful sign-in. Email links opened on another browser/device without the plan hint cannot reconstruct the original intent; billing remains selectable manually.

Public metadata is generated during the production build for the known public pages. Set VITE_PUBLIC_ORIGIN only after confirming the HTTPS domain. Without it the build is non-indexable. Privacy and terms remain drafts and non-indexable. The deployment must serve public route HTML before SPA fallback, rewrite non-public routes to private.html (or equivalent noindex fallback), and apply X-Robots-Tag: noindex on private routes. Do not use robots.txt as an authorization boundary. VITE_SUPPORT_EMAIL is optional and must be verified by the owner.

The new browser jobs run a focused public navigation/keyboard smoke suite in Firefox and WebKit; existing Edge desktop/tablet/phone and PWA coverage remains. This is browser-engine coverage, not actual iOS/Android devices or full WCAG conformance. Accessibility automation, authenticated cross-browser journeys, real-device validation and production performance measurements remain to be completed.

## Accessibility, reliability and build budgets

Use npm run test:accessibility for full-document automated WCAG 2.x A/AA checks on representative public, authentication, client access and authenticated workspace pages. The browser tests use isolated test fixtures only. Firefox and WebKit also exercise a signed-in owner journey. Reduced-motion preferences and safe route recovery are supported. The production build checks compressed asset budgets (entry static imports, CSS and all emitted JS); these are build-size limits, not measured production Core Web Vitals. Record actual numbers from CI. Real-device and hosted performance tests are still required.
