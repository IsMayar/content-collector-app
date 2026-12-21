import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

// Use the real production build with an isolated, disconnected API.
// Block service workers only in this test file so interception is reliable.
test.use({ serviceWorkers: 'block' })

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (route) =>
    route.fulfill({
      status: 503,
      contentType: 'application/json',
      headers: { 'Cache-Control': 'no-store' },
      body: JSON.stringify({ error: 'STAGING_API_UNAVAILABLE' }),
    }),
  )
})

for (const [path, heading] of [
  ['/how-it-works', 'From request to approved content.'],
  ['/pricing', 'Simple plans. Better projects.'],
  ['/help', 'How can we help you?'],
  ['/privacy', 'Privacy Policy'],
  ['/terms', 'Terms of Service'],
] as const) {
  for (const suffix of ['', '/']) {
    test('disconnected API: ' + path + suffix, async ({ page }) => {
      // First establish the real failed session state, rather than merely
      // checking the public page before the bootstrap request finishes.
      await page.goto('/sign-in')
      const alert = page.getByRole('alert')
      await expect(alert).toContainText('We couldn’t check your session')

      await Promise.all([
        page.waitForResponse(
          (response) =>
            response.url().endsWith('/api/v1/auth/csrf') &&
            response.status() === 503,
        ),
        page.goto(path + suffix),
      ])
      const main = page.getByRole('main')
      await expect(main).toHaveCount(1)
      const title = main.getByRole('heading', { name: heading, exact: true })
      await expect(title).toBeVisible()
      const error = page.getByText('We couldn’t check your session')
      await expect(error).toHaveCount(0)
      const result = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
      expect(
        result.violations.map(({ id, nodes }) => ({
          id,
          targets: nodes.map(({ target }) => target),
        })),
      ).toEqual([])
    })
  }
}

test('private session failure has a main landmark', async ({ page }) => {
  for (const path of ['/sign-in/', '/app/onboarding/']) {
    await page.goto(path)
    const main = page.getByRole('main')
    await expect(main).toHaveCount(1)
    const alert = main.getByRole('alert')
    await expect(alert).toContainText('We couldn’t check your session')
    const retry = main.getByRole('button', { name: 'Try again' })
    await expect(retry).toBeVisible()
    const robots = page.locator('meta[name="robots"]')
    await expect(robots).toHaveAttribute('content', 'noindex, nofollow')
    const result = await new AxeBuilder({ page })
      .withRules(['landmark-one-main'])
      .analyze()
    expect(result.violations).toEqual([])
  }
})

test('production pricing defaults to Free-only', async ({ page }) => {
  await page.goto('/pricing')
  await expect(
    page.getByRole('link', { name: 'Get started free' }),
  ).toHaveAttribute('href', '/sign-up')
  for (const plan of ['Solo', 'Agency']) {
    await expect(
      page.getByRole('button', { name: plan + ' — Coming soon' }),
    ).toBeDisabled()
    await expect(
      page.getByRole('link', { name: 'Explore ' + plan }),
    ).toHaveCount(0)
  }
})
