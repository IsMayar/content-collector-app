import {
  mainReady,
  agencyReadsReady,
  createProjectReady,
} from './helpers/readiness'
import { test, expect, type Page } from '@playwright/test'
import { Buffer } from 'node:buffer'
test.setTimeout(90000)
async function signIn(page: Page, email = 'owner@studio.example') {
  await page.goto('/sign-in')
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password', { exact: true }).fill('ContentDemo!2026')
  const signedIn = page.waitForResponse(
    (r) => new URL(r.url()).pathname === '/api/v1/me' && r.status() === 200,
  )
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await signedIn
  await mainReady(page)
  await agencyReadsReady(page)
  await expect(
    page.getByRole('heading', { name: /Welcome back,|Good morning,/ }),
  ).toBeVisible()
}
async function settingsView(page: Page, name: string) {
  await page.getByRole('button', { name: 'Profile and settings' }).click()
  await page
    .getByRole('navigation', { name: 'Personal and workspace settings' })
    .getByRole('link', { name, exact: true })
    .click()
  await mainReady(page)
  await agencyReadsReady(page)
}
async function nav(page: Page, name: string) {
  if (name === 'Settings') {
    await settingsView(page, 'Workspace settings')
    return
  }

  const mobile = page.getByRole('navigation', {
    name: 'Mobile workspace navigation',
  })
  if ((page.viewportSize()?.width || 1440) < 768) {
    const summary = page.getByText('Workspace menu', { exact: true })
    await expect(summary).toBeVisible()
    if (!(await mobile.isVisible())) await summary.click()
    await mobile.getByRole('link', { name, exact: true }).click()
    if (await mobile.isVisible()) await summary.click()
  } else
    await page
      .getByRole('navigation', { name: 'Workspace navigation', exact: true })
      .getByRole('link', { name, exact: true })
      .click()
  await mainReady(page)
  await agencyReadsReady(page)
}
async function publicNav(page: Page) {
  if ((page.viewportSize()?.width || 1440) < 1024) {
    const open = page.getByRole('button', {
      name: 'Open navigation',
      exact: true,
    })
    if (await open.isVisible()) await open.click()
    return page.getByRole('navigation', {
      name: 'Mobile navigation',
      exact: true,
    })
  }
  return page.getByRole('navigation', { name: 'Main navigation', exact: true })
}
async function noOverflow(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
}
test('owner client draft immutable review approved export', async ({
  page,
}, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await signIn(page)
  await nav(page, 'Projects')
  await page
    .getByRole('link', { name: 'Lamar Dental website', exact: true })
    .click()
  const agencyProjectUrl = new URL(page.url()).pathname + '?tab=checklist'
  await page.getByRole('link', { name: 'Access', exact: true }).click()
  await page
    .getByRole('button', { name: /^(Invite|Resend invitation)$/ })
    .click()
  const invitation = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname.endsWith('/invite') &&
      r.request().method() === 'POST' &&
      r.ok(),
  )
  await page
    .getByRole('dialog', { name: 'Send client invitation?' })
    .getByRole('button', { name: 'Send invitation' })
    .click()
  const { demoUrl } = await (await invitation).json()
  await page.evaluate(async (target: string) => {
    const modulePath = '/src/app/router/AppRouter.tsx'
    const { router } = await import(modulePath)
    await router.navigate(target)
  }, demoUrl)
  await expect(
    page.getByRole('heading', { name: "You're invited to a project" }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Open my project' }).click()
  await page.getByRole('button', { name: 'Continue section' }).first().click()
  await expect(
    page.getByRole('heading', { name: 'Lamar Dental website', exact: true }),
  ).toBeVisible()
  await expect(
    page
      .getByRole('navigation', { name: 'Client project views' })
      .getByRole('button', { name: 'Checklist', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
  const questionTitle = await page.locator('.answer-title').innerText()
  const response = page.getByLabel('Your response', { exact: true })
  await response.fill('Lamar Dental — synthetic client content')
  await expect(
    page.getByText('All changes saved', { exact: true }),
  ).toBeVisible()
  await noOverflow(page)
  await page.screenshot({
    path: info.outputPath('client-editor.png'),
    fullPage: true,
  })
  await page
    .getByRole('button', { name: 'Submit for review', exact: true })
    .click()
  await expect(
    page.getByText('Your submission is waiting for review.', { exact: false }),
  ).toBeVisible()
  await page.evaluate(async (target) => {
    const modulePath = '/src/app/router/AppRouter.tsx'
    const { router } = await import(modulePath)
    await router.navigate(target)
  }, agencyProjectUrl)
  await page
    .getByRole('navigation', { name: 'Project sections' })
    .getByRole('link', { name: 'Review', exact: true })
    .click()
  await page
    .getByRole('navigation', { name: 'Review queue' })
    .getByRole('button', { name: new RegExp(questionTitle) })
    .click()
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page
    .getByRole('button', { name: 'Copy submitted answer' })
    .press('Enter')
  await expect(
    page.getByRole('button', {
      name: 'Copy submitted answer',
      exact: true,
    }),
  ).toHaveText('Copied')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    'Lamar Dental — synthetic client content',
  )
  await noOverflow(page)
  await expect(
    page.getByText('Lamar Dental — synthetic client content', { exact: true }),
  ).toBeVisible()

  await page
    .getByRole('button', { name: 'Approve & next', exact: true })
    .click()
  await expect(
    page.getByText(questionTitle + ' approved.', { exact: false }),
  ).toBeVisible()
  await page
    .getByRole('navigation', { name: 'Project sections' })
    .getByRole('link', { name: 'Exports', exact: true })
    .click()
  await page.getByRole('button', { name: 'New export' }).click()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByLabel(/I understand this is a partial export/).check()
  await page
    .getByRole('button', { name: 'Create approved export', exact: true })
    .click()
  await expect(
    page.getByRole('button', { name: 'Download', exact: true }),
  ).toBeVisible()
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download', exact: true }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/\.zip$/)
  await noOverflow(page)
  await page.screenshot({
    path: info.outputPath('approved-export.png'),
    fullPage: true,
  })
  expect(errors).toEqual([])
})
test('project deletion confirms retention, removes access and exposes cleanup progress', async ({
  page,
}) => {
  await signIn(page)
  await page
    .getByRole('link', { name: 'Lamar Dental website', exact: true })
    .click()
  await page.getByLabel('Project actions', { exact: true }).click()
  await page
    .getByRole('button', { name: 'Delete project', exact: true })
    .click()
  const confirmation = page.getByRole('dialog', { name: 'Delete project?' })
  await expect(confirmation).toContainText('30-day retention period')
  await confirmation
    .getByRole('button', { name: 'Cancel', exact: true })
    .click()
  await expect(
    page.getByRole('heading', { name: 'Lamar Dental website', exact: true }),
  ).toBeVisible()
  await page.getByLabel('Project actions', { exact: true }).click()
  await page
    .getByRole('button', { name: 'Delete project', exact: true })
    .click()
  const deleted = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      new URL(response.url()).pathname.endsWith('/delete-request'),
  )
  await confirmation
    .getByRole('button', { name: 'Delete project', exact: true })
    .click()
  expect((await deleted).status()).toBe(200)
  await expect(page).toHaveURL(/\/projects\?deletion=/)
  await expect(
    page.getByRole('region', { name: 'Project deletion status' }),
  ).toContainText(
    'Client access is revoked. Permanent cleanup is scheduled after',
  )
  await expect(
    page.getByRole('link', { name: 'Lamar Dental website', exact: true }),
  ).toHaveCount(0)
  await noOverflow(page)
})

test('all project types, template previews, settings and keyboard reorder', async ({
  page,
}, info) => {
  await signIn(page)
  const documentNavigations: string[] = []
  page.on('request', (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame())
      documentNavigations.push(new URL(request.url()).pathname)
  })
  await nav(page, 'Templates')
  await expect(
    page.getByRole('heading', { name: 'Project templates', exact: true }),
  ).toBeVisible()
  await page
    .getByRole('button', { name: 'Preview', exact: true })
    .first()
    .click()
  await expect(
    page.getByRole('heading', { name: /Requested content/ }),
  ).toBeVisible()
  await noOverflow(page)
  await page.screenshot({
    path: info.outputPath('templates.png'),
    fullPage: true,
  })
  for (const [type, name] of [
    ['WEBSITE', 'Website journey'],
    ['WEB_APP', 'Web app journey'],
    ['MOBILE_APP', 'Mobile app journey'],
  ]) {
    await nav(page, 'Projects')
    await page
      .getByRole('link', { name: 'Create project', exact: false })
      .first()
      .click()
    await page
      .getByRole('navigation', { name: 'Project type', exact: true })
      .getByRole('button', {
        name:
          type === 'WEBSITE'
            ? 'Website'
            : type === 'WEB_APP'
              ? 'Web app'
              : 'Mobile app',
        exact: true,
      })
      .click()
    await page.locator('.reference-template-tile').first().click()
    await page.getByRole('button', { name: 'Use this template' }).click()
    await page.getByLabel('Project name', { exact: true }).fill(name)
    await page
      .getByLabel('Customer', { exact: true })
      .selectOption({ label: 'Lamar Dental' })
    await page.getByLabel('Due date', { exact: true }).fill('2026-12-20')
    await page.getByRole('button', { name: 'Continue to review' }).click()
    await createProjectReady(page, 'Save as draft')
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
    await noOverflow(page)
    await page.getByRole('link', { name: 'Edit request', exact: true }).click()

    const move = page.getByRole('button', { name: /Move .+ down/ }).first()
    await move.focus()
    await page.keyboard.press('Enter')
    await expect(
      page.getByText('Order updated.', { exact: true }),
    ).toBeVisible()
  }
  for (const [link, heading] of [
    ['Team', 'Team'],
    ['Insights', 'Insights'],
    ['Settings', 'Workspace settings'],
  ]) {
    await nav(page, link)
    await expect(
      page.getByRole('heading', { name: heading, exact: true }),
    ).toBeVisible()
    await noOverflow(page)
  }
  await page.screenshot({
    path: info.outputPath('workspace-settings.png'),
    fullPage: true,
  })
  expect(
    documentNavigations,
    'Wizard and workspace links must preserve the SPA session',
  ).toEqual([])
})
test('public landing and pricing remain responsive and keyboard accessible', async ({
  page,
}, info) => {
  await page.goto('/')
  await mainReady(page)
  await expect(
    page.getByRole('heading', { name: /Collect website content/ }),
  ).toBeVisible()
  await noOverflow(page)
  await page.screenshot({
    path: info.outputPath('landing.png'),
    fullPage: true,
  })
  await page.keyboard.press('Tab')
  await expect(
    page.getByRole('link', { name: 'Skip to content' }),
  ).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('main')).toBeFocused()
  await (
    await publicNav(page)
  )
    .getByRole('link', { name: 'Pricing', exact: true })
    .click()
  await expect(
    page.getByRole('heading', {
      name: 'Simple pricing for freelance web designers and agencies.',
      exact: true,
    }),
  ).toBeVisible()
  await noOverflow(page)
})

test('public legal documents use simple navigation without demo chrome', async ({
  page,
}) => {
  await page.goto('/')
  await mainReady(page)
  await expect(
    (await publicNav(page)).getByRole('link', { name: 'Product', exact: true }),
  ).toHaveAttribute('aria-current', 'page')
  await (
    await publicNav(page)
  )
    .getByRole('link', { name: 'How it works', exact: true })
    .click()
  await expect(page).toHaveURL(/how-it-works$/)
  const footer = page.getByRole('navigation', { name: 'Legal navigation' })
  await footer.getByRole('link', { name: 'Privacy' }).click()
  for (const [title, section] of [
    ['Privacy Policy', '5. Your rights'],
    ['Terms of Service', '4. Service availability'],
  ]) {
    await expect(
      page.getByRole('heading', { name: title, exact: true }),
    ).toBeVisible()
    await expect(
      page.getByRole('heading', { name: section, exact: true }),
    ).toBeVisible()
    await expect(
      page.getByText('Policy draft — not approved for publication', {
        exact: true,
      }),
    ).toBeVisible()
    await expect(page.getByLabel('Development environment')).toHaveCount(0)
    await expect(page.getByText('Demo scenarios', { exact: true })).toHaveCount(
      0,
    )
    await expect(
      page.getByRole('navigation', { name: 'Document sections' }),
    ).toHaveCount(0)
    await noOverflow(page)
    if (title === 'Privacy Policy')
      await footer.getByRole('link', { name: 'Terms' }).click()
  }
  await (
    await publicNav(page)
  )
    .getByRole('link', { name: 'Product', exact: true })
    .click()
  await expect(page).toHaveURL((url) => url.pathname === '/' && !url.hash)
  await footer.getByRole('link', { name: 'Terms' }).click()
  await publicNav(page)
  await page
    .getByRole('banner')
    .getByRole('link', { name: 'Sign in', exact: true })
    .click()
  await expect(
    page.getByRole('heading', { name: 'Welcome back' }),
  ).toBeVisible()
  await expect(page.getByLabel('Development environment')).toHaveCount(0)
})

test('wizard preserves details and item drawer traps and restores keyboard focus', async ({
  page,
}) => {
  await signIn(page)
  await nav(page, 'Projects')
  await page.getByRole('link', { name: 'Create project' }).click()
  await page.locator('.reference-template-tile').first().click()
  await page.getByRole('button', { name: 'Use this template' }).click()
  await page
    .getByLabel('Project name', { exact: true })
    .fill('Wizard review verification')
  await page
    .getByLabel('Customer', { exact: true })
    .selectOption({ label: 'Lamar Dental' })
  await page.getByLabel('Due date', { exact: true }).fill('2026-12-20')
  await page.getByRole('button', { name: 'Continue to review' }).click()
  await expect(
    page.getByRole('heading', { name: 'Review and create your project' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByLabel('Project name', { exact: true })).toHaveValue(
    'Wizard review verification',
  )
  await page.getByRole('button', { name: 'Continue to review' }).click()
  await createProjectReady(page, 'Save as draft')
  await expect(
    page.getByRole('heading', {
      name: 'Wizard review verification',
      exact: true,
    }),
  ).toBeVisible()

  await expect(
    page.getByRole('button', { name: 'Add question', exact: true }),
  ).toBeVisible()
  const edit = page.locator('button[aria-label^="Edit "]').first()
  await edit.click()
  const drawer = page.getByRole('dialog', { name: 'Edit question' })
  await expect(drawer).toBeVisible()
  await drawer.getByRole('button', { name: 'Close question editor' }).focus()
  await page.keyboard.press('Shift+Tab')
  expect(
    await drawer.evaluate((el) => el.contains(document.activeElement)),
  ).toBe(true)
  await page.keyboard.press('Escape')
  await expect(drawer).not.toBeVisible()
  await expect(edit).toBeFocused()
  await noOverflow(page)
})

test('client upload processing and manual writing preserve submission choice', async ({
  page,
}, info) => {
  await page.goto('/client/access#token=client-demo')
  await page.getByRole('button', { name: 'Open my project' }).click()
  await page.getByRole('button', { name: 'Continue section' }).first().click()
  await page
    .getByRole('navigation', { name: 'Collection checklist' })
    .getByRole('button', { name: 'Hero photo', exact: false })
    .click()
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a1XkAAAAASUVORK5CYII=',
    'base64',
  )
  await page.getByLabel('Choose images from library or files').setInputFiles({
    name: 'synthetic-photo.png',
    mimeType: 'image/png',
    buffer: png,
  })
  await expect(page.getByText('READY', { exact: true })).toBeVisible({
    timeout: 15000,
  })
  await expect(
    page.getByText('All changes saved', { exact: true }),
  ).toBeVisible()
  await page
    .getByRole('button', { name: 'Submit for review', exact: true })
    .click()
  await expect(
    page.getByText('Your submission is waiting for review.', { exact: false }),
  ).toBeVisible()
  await noOverflow(page)
  await page.screenshot({
    path: info.outputPath('client-upload.png'),
    fullPage: true,
  })
  await page
    .getByRole('navigation', { name: 'Collection checklist' })
    .getByRole('button', { name: 'Short introduction', exact: false })
    .click()
  // This legacy synthetic portal has no AI authoring UI. Explicit acceptance is
  // exercised by AiAssistant units and the real HTTPS collection journey.
  await expect(page.getByRole('button', { name: 'Help me draft' })).toHaveCount(
    0,
  )
  await page
    .getByLabel('Your response', { exact: true })
    .fill('A manually entered introduction remains a draft.')
  await expect(
    page.getByText('All changes saved', { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Submit for review', exact: true }),
  ).toBeEnabled()
  await expect(
    page.getByText('Your submission is waiting for review.', { exact: false }),
  ).toHaveCount(0)
  await noOverflow(page)
})

async function setScenario(page: Page, scenario: string) {
  await page.evaluate(async (value) => {
    const storePath = '/src/app/store/store.ts'
    const apiPath = '/src/services/api/resourceApi.ts'
    const { store } = await import(storePath)
    const { workspaceApi } = await import(apiPath)
    await store
      .dispatch(
        workspaceApi.endpoints.command.initiate({
          url: 'demo/scenario',
          method: 'POST',
          body: { scenario: value },
        }),
      )
      .unwrap()
  }, scenario)
}

test('API failures, billing grace and read-only states offer deliberate recovery', async ({
  page,
}) => {
  await signIn(page)
  await nav(page, 'Projects')
  await setScenario(page, 'list-failure')
  await expect(
    page.getByRole('heading', { name: 'Couldn’t load this view' }),
  ).toBeVisible()
  await setScenario(page, 'normal')
  await expect(
    page.getByRole('link', { name: 'Lamar Dental website', exact: true }),
  ).toBeVisible()
  await setScenario(page, 'read-only')
  await expect(
    page.getByText('This workspace is read-only.', { exact: false }),
  ).toBeVisible()
  await noOverflow(page)
  await setScenario(page, 'grace')
  await settingsView(page, 'Billing & usage')
  await expect(page.getByText('PAST DUE', { exact: true })).toBeVisible()
  await page.route('https://billing.stripe.com/test-fixture', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<h1>Hosted billing test</h1>',
    }),
  )
  await page.getByRole('button', { name: 'Manage subscription' }).click()
  await expect(page).toHaveURL('https://billing.stripe.com/test-fixture')
  await expect(
    page.getByRole('heading', { name: 'Hosted billing test' }),
  ).toBeVisible()
}) => {
  await signIn(page)
  await nav(page, 'Projects')
  const scenarios = page.getByText('Demo scenarios', { exact: true })
  await scenarios.click()
  await page
    .getByLabel('Scenario', { exact: true })
    .selectOption('list-failure')
  await page.getByRole('button', { name: 'Apply scenario' }).click()
  await expect(
    page.getByRole('heading', { name: 'Couldn’t load this view' }),
  ).toBeVisible()
  await page.getByLabel('Scenario', { exact: true }).selectOption('normal')
  await page.getByRole('button', { name: 'Apply scenario' }).click()
  await expect(
    page.getByRole('link', { name: 'Lamar Dental website', exact: true }),
  ).toBeVisible()
  await page.getByLabel('Scenario', { exact: true }).selectOption('grace')
  await page.getByRole('button', { name: 'Apply scenario' }).click()
  await scenarios.click()
  await settingsView(page, 'Billing & usage')
  await expect(page.getByText('PAST DUE', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Manage subscription' }).click()
  await expect(
    page.getByText('Mock hosted billing return.', { exact: false }),
  ).toBeVisible()
  await nav(page, 'Projects')
  await page.getByText('Demo scenarios', { exact: true }).click()
  await page.getByLabel('Scenario', { exact: true }).selectOption('read-only')
  await page.getByRole('button', { name: 'Apply scenario' }).click()
  await expect(
    page.getByText('This workspace is read-only.', { exact: false }),
  ).toBeVisible()
  await noOverflow(page)
})

test('team invitation, supported client upload and agency file handoff', async ({
  page,
}, info) => {
  await signIn(page)
  await nav(page, 'Team')
  await page.getByRole('button', { name: 'Invite member' }).click()
  await expect(
    page.getByRole('dialog', { name: 'Invite team member' }),
  ).toBeVisible()
  await page.getByLabel('Teammate email').fill('new-member@example.test')
  await expect(
    page.getByRole('dialog').getByText(/assign project access/),
  ).toBeVisible()
  await page.screenshot({
    path: info.outputPath('team-invitation.png'),
    fullPage: true,
  })
  await noOverflow(page)
  await page.getByRole('button', { name: 'Send invitation' }).click()
  await expect(
    page.getByRole('cell').filter({ hasText: 'new-member@example.test' }),
  ).toBeVisible()
  await nav(page, 'Projects')
  await page
    .getByRole('link', { name: 'Lamar Dental website', exact: true })
    .click()
  await page
    .getByRole('navigation', { name: 'Project sections' })
    .getByRole('link', { name: 'Files', exact: true })
    .click()
  const agencyUrl = new URL(page.url()).pathname
  await expect(page.getByRole('button', { name: /Upload files/ })).toHaveCount(
    0,
  )
  await page.evaluate(async (target) => {
    const modulePath = '/src/app/router/AppRouter.tsx'
    const { router } = await import(modulePath)
    await router.navigate(target)
  }, '/client/access#token=client-demo')
  await page.getByRole('button', { name: 'Open my project' }).click()
  await page.getByRole('button', { name: 'Continue section' }).first().click()
  await page
    .getByRole('navigation', { name: 'Collection checklist' })
    .getByRole('button', { name: 'Hero photo', exact: false })
    .click()
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a1XkAAAAASUVORK5CYII=',
    'base64',
  )
  await page.getByLabel('Choose images from library or files').setInputFiles({
    name: 'client-photo.png',
    mimeType: 'image/png',
    buffer: png,
  })
  await expect(page.getByText('READY', { exact: true })).toBeVisible({
    timeout: 15000,
  })
  await expect(
    page.getByText('All changes saved', { exact: true }),
  ).toBeVisible()
  await page.evaluate(async (target) => {
    const modulePath = '/src/app/router/AppRouter.tsx'
    const { router } = await import(modulePath)
    await router.navigate(target)
  }, agencyUrl + '?tab=files')
  await page.getByLabel('Search project files').fill('client-photo')
  await page.getByLabel('File type').selectOption('image')
  await page.getByLabel('File status').selectOption('READY')
  const file = page
    .getByRole('listitem')
    .filter({ hasText: 'client-photo.png' })
  await expect(file).toHaveCount(1)
  const downloading = page.waitForEvent('download')
  await file.getByRole('button', { name: 'Download', exact: true }).click()
  expect((await downloading).suggestedFilename()).toBe('client-photo.png')
  await noOverflow(page)
  await page.getByLabel('Project actions', { exact: true }).click()
  await page
    .getByRole('link', { name: 'Project completion', exact: true })
    .click()
  await expect(
    page.getByRole('heading', { name: 'Project completion', exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Mark project completed', exact: true }),
  ).toBeDisabled()
  await page.screenshot({
    path: info.outputPath('completion.png'),
    fullPage: true,
  })
  await noOverflow(page)
})

test('account, usage and email reminders expose supported actions only', async ({
  page,
}) => {
  await signIn(page)
  await settingsView(page, 'My account')
  await page
    .getByLabel('Full name', { exact: true })
    .fill('Alex Morgan Updated')
  await page.getByRole('button', { name: 'Save profile', exact: true }).click()
  await expect(page.getByText('Profile saved.', { exact: true })).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Signed-in devices', exact: true }),
  ).toBeVisible()
  await settingsView(page, 'Billing & usage')
  await expect(
    page.getByRole('heading', { name: 'Resource usage' }),
  ).toBeVisible()
  await nav(page, 'Projects')
  await page
    .getByRole('link', { name: 'Lamar Dental website', exact: true })
    .click()
  await page
    .getByRole('navigation', { name: 'Project sections' })
    .getByRole('link', { name: 'Reminders', exact: true })
    .click()
  await expect(
    page.getByRole('heading', { name: 'Reminder schedule' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(
    page.getByText('Reminder settings saved.', { exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Preview email', exact: true }).click()
  const preview = page.getByRole('dialog', { name: 'Preview email' })
  await preview.getByLabel('Client contact').selectOption({ index: 1 })
  await preview.getByRole('button', { name: 'Preview', exact: true }).click()
  await expect(preview.locator('.email-preview-content strong')).toBeVisible()
  await expect(
    preview.locator('.email-preview-content p').first(),
  ).not.toBeEmpty()
  await expect(preview.getByLabel('Channel', { exact: true })).toHaveCount(0)
  await preview.getByRole('button', { name: 'Close Preview email' }).click()
  await expect(
    page.getByText('Counts-only status share', { exact: true }),
  ).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Create counts-only share' }),
  ).toHaveCount(0)
  await noOverflow(page)
})

test('daily digest, deletion cancellation and offline recovery', async ({
  page,
}) => {
  await signIn(page)
  await settingsView(page, 'Notifications')
  await expect(page.getByRole('region', { name: 'Daily digest' })).toBeVisible()
  await page
    .getByRole('button', { name: 'Save preferences', exact: true })
    .click()
  await expect(
    page.getByText('Daily digest preference saved.', { exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Preview email' }).click()
  const digest = page.getByRole('dialog', { name: 'Upcoming digest preview' })
  await expect(digest).toBeVisible()
  await digest
    .getByRole('button', { name: 'Close Upcoming digest preview' })
    .click()
  await settingsView(page, 'Privacy & data')
  await expect(
    page.getByRole('link', { name: 'Privacy Policy', exact: true }),
  ).toBeVisible()
  await settingsView(page, 'Workspace settings')
  await page
    .getByRole('button', { name: 'Request workspace deletion', exact: true })
    .click()
  const dialog = page.getByRole('dialog', {
    name: 'Request workspace deletion',
  })
  await expect(dialog.getByLabel('Current password')).toBeVisible()
  await expect(dialog.getByLabel('Type the workspace name')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      get: () => false,
    })
    window.dispatchEvent(new Event('offline'))
  })
  await expect(
    page.getByText('You’re offline — saves are paused', { exact: true }),
  ).toBeVisible()
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      get: () => true,
    })
    window.dispatchEvent(new Event('online'))
  })
  await expect(
    page.getByText('You’re offline — saves are paused', { exact: true }),
  ).toHaveCount(0)
  await noOverflow(page)
})

test('settings owns billing and selected templates open project details directly', async ({
  page,
}, info) => {
  await signIn(page)
  await expect(
    page.getByRole('link', { name: 'Billing & usage', exact: true }),
  ).toHaveCount(0)
  await settingsView(page, 'Billing & usage')
  await expect(
    page.getByRole('heading', { name: 'Billing & usage', exact: true }).first(),
  ).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Resource usage' }),
  ).toBeVisible()
  for (const type of ['WEBSITE', 'WEB_APP', 'MOBILE_APP']) {
    await nav(page, 'Templates')
    await page.getByLabel('Project type', { exact: true }).selectOption(type)
    const card = page.locator('.template-library-grid .template-card').first()
    await expect(card).toBeVisible()
    const title = await card.getByRole('heading').innerText()
    const use = card.getByRole('link', { name: 'Use template', exact: true })
    const target = new URL((await use.getAttribute('href'))!, page.url())
    if (type === 'WEBSITE')
      await page.screenshot({
        path: info.outputPath('template-library.png'),
        fullPage: true,
      })
    await use.focus()
    await page.keyboard.press('Enter')
    await expect(
      page.getByRole('heading', { name: 'Project details', exact: true }),
    ).toBeVisible()
    await expect(
      page.getByRole('heading', {
        name: 'Choose a template to get started.',
        exact: true,
      }),
    ).toHaveCount(0)
    await expect(page.locator('.wizard-template-summary')).toContainText(title)
    await page
      .getByLabel('Project name', { exact: true })
      .fill(`${type} selected template`)
    await page
      .getByLabel('Customer', { exact: true })
      .selectOption({ label: 'Lamar Dental' })
    await page.getByLabel('Due date', { exact: true }).fill('2026-12-20')
    await page
      .getByRole('button', { name: 'Change template', exact: true })
      .click()
    await expect(
      page.getByRole('heading', {
        name: 'Choose a template to get started.',
        exact: true,
      }),
    ).toBeVisible()
    await page
      .getByRole('button', { name: 'Use this template', exact: false })
      .click()
    await expect(page.getByLabel('Project name', { exact: true })).toHaveValue(
      `${type} selected template`,
    )
    await noOverflow(page)
    if (type === 'WEBSITE')
      await page.screenshot({
        path: info.outputPath('template-project-details.png'),
        fullPage: true,
      })
    await page
      .getByRole('button', { name: 'Continue to review', exact: false })
      .click()
    await expect(page.locator('.summary-list')).toContainText(title)
    const sent = page.waitForRequest(
      (r) =>
        r.method() === 'POST' && /\/projects$/.test(new URL(r.url()).pathname),
    )
    await createProjectReady(page, 'Save as draft')
    expect((await sent).postDataJSON()).toMatchObject({
      projectType: type,
      templateVersionId: target.searchParams.get('template'),
    })
    await expect(
      page.getByRole('heading', {
        name: `${type} selected template`,
        exact: true,
      }),
    ).toBeVisible()
  }
})

test('customers, project contacts and readonly content keep their boundaries', async ({
  page,
}) => {
  await signIn(page)
  await nav(page, 'Projects')
  await page
    .getByRole('link', { name: 'Lamar Dental website', exact: true })
    .click()
  await page.getByRole('link', { name: 'Access', exact: true }).click()
  await page.getByRole('button', { name: 'Rename', exact: true }).click()
  await page
    .getByLabel('Business name', { exact: true })
    .fill('Lamar Dental updated')
  const changed = page.waitForResponse(
    (r) =>
      r.request().method() === 'PATCH' &&
      new URL(r.url()).pathname.includes('/clients/'),
  )
  await page
    .getByRole('dialog', { name: 'Rename customer' })
    .getByRole('button', { name: 'Save changes', exact: true })
    .click()
  expect((await changed).status()).toBe(200)
  await expect(
    page.getByText('Customer updated.', { exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Invite client', exact: true }).click()
  const invitation = page.getByRole('dialog', { name: 'Invite client' })
  await expect(invitation.getByLabel('Contact name')).toBeVisible()
  await expect(invitation.getByLabel('Email address')).toBeVisible()
  await invitation.getByRole('button', { name: 'Cancel', exact: true }).click()
  await page.getByRole('link', { name: 'Edit request', exact: true }).click()
  await expect(
    page.getByRole('link', { name: 'Client preview', exact: true }),
  ).toHaveCount(0)
  await expect(
    page.getByRole('heading', { name: 'Edit content request', exact: true }),
  ).toBeVisible()
  await expect(page.locator('.content-question textarea')).toHaveCount(0)
  await noOverflow(page)
})

test('profile settings preserve account workspace billing and privacy destinations', async ({
  page,
}) => {
  await signIn(page)
  for (const [name, heading] of [
    ['My account', 'My account'],
    ['Workspace settings', 'Workspace settings'],
    ['Billing & usage', 'Billing & usage'],
    ['Privacy & data', 'Privacy & data'],
    ['Notifications', 'Notifications'],
  ]) {
    await settingsView(page, name)
    await expect(
      page.getByRole('heading', { name: heading, exact: true }).first(),
    ).toBeVisible()
    await expect(
      page.getByRole('navigation', { name: 'Settings navigation' }),
    ).toHaveCount(0)
    await noOverflow(page)
  }
  await settingsView(page, 'My account')
  await expect(
    page.getByRole('button', { name: 'Save profile', exact: true }),
  ).toBeVisible()
  await nav(page, 'Team')
  await expect(
    page.getByRole('heading', { name: 'Team', exact: true }),
  ).toBeVisible()
})

test('project navigation stays compact and preserves submitted-history deep links', async ({
  page,
}) => {
  await signIn(page)
  await nav(page, 'Projects')
  await page
    .getByRole('link', { name: 'Lamar Dental website', exact: true })
    .click()
  const tabs = page.getByRole('navigation', { name: 'Project sections' })
  await expect(tabs.getByRole('link')).toHaveCount(7)
  await expect(
    tabs.getByRole('link', { name: 'Edit request', exact: true }),
  ).toHaveAttribute('aria-current', 'page')
  await expect(
    tabs.getByRole('link', { name: 'Overview', exact: true }),
  ).toHaveCount(0)
  await expect(
    tabs.getByRole('button', { name: 'More', exact: true }),
  ).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Add question', exact: true }),
  ).toBeVisible()
  for (const width of [1440, 1280, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 850 })
    await noOverflow(page)
  }
  await expect(
    page.getByRole('navigation', { name: 'Content sections' }),
  ).toBeVisible()

  await expect(
    page.getByRole('button', { name: 'Add question', exact: true }),
  ).toBeVisible()
  const path = new URL(page.url()).pathname
  await page.evaluate(async (target) => {
    const modulePath = '/src/app/router/AppRouter.tsx'
    const { router } = await import(modulePath)
    await router.navigate(target)
  }, path + '?tab=submissions')
  await expect(
    tabs.getByRole('link', { name: 'Review', exact: true }),
  ).toHaveAttribute('aria-current', 'page')
  await expect(
    page.getByRole('heading', { name: 'Content review', exact: true }),
  ).toBeVisible()
  await expect(page.getByText('This project view is unavailable')).toHaveCount(
    0,
  )
  await tabs.getByRole('link', { name: 'Files', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'Project files', exact: true }),
  ).toBeVisible()
  await noOverflow(page)
})

test('Insights keeps workspace totals separate from the selected project', async ({
  page,
}) => {
  await signIn(page)
  await nav(page, 'Insights')
  await expect(
    page.getByText('Approval progress', { exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Content pipeline', exact: true }),
  ).toBeVisible()
  const projectSelect = page.getByRole('combobox', {
    name: 'Choose a project',
  })
  await expect(projectSelect).not.toHaveValue('')
  await expect(
    page.getByRole('link', { name: 'Open project', exact: true }),
  ).toBeVisible()
  const pipeline = page.getByRole('img', {
    name: /^Workspace content pipeline:/,
  })
  const workspaceTotals = await pipeline.getAttribute('aria-label')
  await projectSelect.selectOption({ label: 'Lamar Dental website' })
  await expect(pipeline).toHaveAttribute('aria-label', workspaceTotals!)
  await expect(
    page.getByRole('heading', { name: 'Lamar Dental website', exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('link', { name: 'Open project', exact: true }),
  ).toHaveAttribute('href', /[?]tab=checklist$/)
  await expect(
    page.getByText(/Advanced analytics|Template friction/),
  ).toHaveCount(0)
  for (const width of [1440, 1280, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 850 })
    await noOverflow(page)
  }
})
