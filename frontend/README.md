# Website Content Collector frontend

From PowerShell:

```powershell
Set-Location -LiteralPath 'D:\F drive data\Website Content Collector\frontend'
npm ci
if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed; do not start Vite yet.' }
npm run dev
```

Open http://127.0.0.1:5173/sign-in with the real backend running. For isolated frontend tests, `npm run dev:mock` explicitly enables MSW, with a visible development label and synthetic accounts. No running backend or database is needed in mock mode; a complete repository checkout is required because mock templates reuse the backend seed. Use `owner@studio.example`, `solo@studio.example` or `member@studio.example` with the documented synthetic password `ContentDemo!2026` only in mock mode.

For later mock starts, run only `npm run dev:mock`. Use `npm run dev` with mocks disabled when integrating the owner's backend. The default API base is `/api/v1/`; Vite proxies `/api` to `http://127.0.0.1:8080`. Environment names are documented in `.env.example` and [the handoff](../docs/FRONTEND_BACKEND_HANDOFF.md). The real API is the default for application development. Mock mode is for isolated UI regression and failure scenarios only; it is not a production fallback.

Before `npm ci`, stop this project's dev/preview servers with Ctrl+C. Windows locks native dependencies while Vite runs; a failed install can leave Vite unavailable until installation succeeds.

```powershell
npm run typecheck
npm run build
npm run lint
npm test
npm run test:browser
npm run test:pwa
npm run format:check
npm run preview
```

`test:browser` starts an isolated mock server on port 5174 and runs desktop (1440×1000), tablet (768×1024) and phone (360×800) scenarios in installed Microsoft Edge, then stops it. Override the channel with `$env:PLAYWRIGHT_CHANNEL='chromium'` after installing Playwright Chromium using `npx playwright install chromium`. Traces/screenshots are in ignored `.artifacts/playwright/e2e/`; reproduce a failure with `npx playwright show-trace <trace.zip>`.

Preview serves production output on http://127.0.0.1:4173 with mocks disabled. It requires the real API for session bootstrap; production mocking cannot be enabled through VITE_ENABLE_MOCKS, and the development mock worker is excluded from the build. Production hosting must rewrite application routes to `index.html`.

## Structure

Application bootstrapping lives in src/app (App, main, router and store). Features own api/components/pages/schemas/types folders: auth, projects, workspace, templates, structure-editor and the client, settings, billing, analytics, reminders, AI, review and public areas. Reusable components/hooks/types/utilities live in src/shared; page shells in src/layouts; HTTP/RTK infrastructure in src/services/api; public environment configuration in src/config/env.ts. src/styles/globals.css is the single CSS entry. [Exact architecture and ownership](ARCHITECTURE.md).

Unit/component tests and setup are in tests/unit. Browser journeys remain tests/e2e, production cache checks tests/pwa, and the real HTTPS harness tests/integration/real-auth. All outputs stay under .artifacts. The @/ alias remains src. The dependency lock and root build/configuration files remain required. API paths and reducer identities are unchanged; strict TypeScript, React StrictMode, in-memory access tokens and separate agency/client stores remain enforced.

## Product preview

Start at `/` or `/sign-in`. Sign in as the owner, open **Projects**, then **Lamar Dental website**. **Client access → Send / resend invite → Open client access** creates a synthetic invitation. Explicitly open it, fill an item, wait for autosave and submit. Return through the home brand and **Open workspace**; use **Review** to request changes or approve, then **Exports** to download an approved snapshot. ZIP, JSON and Markdown downloads contain synthetic content.

The mock gallery reads the canonical `backend/src/main/resources/templates/starter_templates.json` directly; there is no separately maintained frontend catalog. Production reads the database-backed API. The gallery includes all ten supplied templates. Create Website, Web application and Mobile application projects; each copies an independent structure. Assignments and review/export permissions are separate. Members see assigned projects only. Owner preview never opens a live client session.

The development-only **Demo scenarios** disclosure supports empty/list failure, quota, read-only, grace, limit reached, AI/export failure, conflicts and expired client sessions. Normal restores write entitlement; full reload resets all mock state. File names containing `reject`, `virus` or `password` simulate rejection; `failed` simulates processing failure. Synthetic SMS verification uses `123456`. No actual AI provider, scanner, email, SMS or payment service is called.

The production PWA caches a fixed public allowlist only. Private pages, APIs, tokens, answers and files are never cached. Offline navigation shows a reconnect page; offline editing is not promised. `npm run test:pwa` builds production output and checks the worker/cache boundary using Edge on isolated port 5175. Mock browser testing uses port 5174.

## Setup references

Original foundation references checked 21 October 2026; FE01 additions checked 22 October 2026:

- [Vite](https://vite.dev/guide/): React/TypeScript integration and Node requirements.
- [Tailwind with Vite](https://tailwindcss.com/docs/installation/using-vite): `@tailwindcss/vite` and CSS import.
- [HeroUI v3](https://heroui.com/en/docs/react/getting-started/quick-start): React 19+, Tailwind v4, styles after Tailwind.
- [React Router](https://reactrouter.com/start/data/installation): browser router and RouterProvider.
- [RTK Query](https://redux.js.org/toolkit/rtk-query/overview): API reducers and middleware.
- [MSW browser](https://mswjs.io/guides/integrations/browser) and [Node](https://mswjs.io/guides/integrations/node): shared request interception.
- [React Hook Form](https://react-hook-form.com/get-started): forms and schema resolvers.
- [Vitest](https://vitest.dev/guide/): test runner.
- [ESLint flat configuration](https://eslint.org/docs/latest/use/configure/configuration-files).

Direct dependency versions are resolved exactly in `package.json`; `package-lock.json` records the full dependency tree. Use `npm ci` to reproduce it.


## Verification and generated files

Run the checks from one fail-fast command; logs are written outside the frontend root:

```powershell
Set-Location -LiteralPath 'D:\F drive data\Website Content Collector\frontend'
.\scripts\Verify-Frontend.ps1
# Include browser and production PWA checks when Edge is available:
.\scripts\Verify-Frontend.ps1 -Browser -Pwa
```

Real HTTPS acceptance is launched by the existing backend test, which now resolves `tests/integration/real-auth/browser-check.mjs`. From backend, run `.\mvnw.cmd '-Dtest=RealAuthenticationBrowserCheck' test`.

Keep `.gitignore`, `.prettierrc.json`, package.json/package-lock.json, index.html and the Vite/TypeScript/ESLint/Playwright configuration files at the frontend root. They are active tooling inputs. `node_modules` and `dist` are generated dependency/build directories. Old root-level audit logs are disposable; current logs and TypeScript caches belong under ignored `.artifacts/`. Never move `.env.local` into source or commit it. See [ARCHITECTURE.md](ARCHITECTURE.md) for ownership and organization rules.

## T12 customer/contact and preview integration

Open a project’s Client access tab to list/create workspace customers, edit a business name with its current version, and save project contacts. Project creation already associates the selected customer. The Client preview tool is an authenticated, read-only owner view of the independent project structure; it sends no client answer, upload or submission writes. Real invitation/session workflows are deferred, with explanatory disabled controls. No new dependencies or runtime setup. [Architecture](ARCHITECTURE.md) and [exact acceptance/contracts](../docs/T12_CLIENT_CONTACTS_AND_PREVIEW.md).
