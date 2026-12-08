import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

async function audit(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(
    result.violations.map(({ id, impact, nodes }) => ({
      id,
      impact,
      nodes: nodes.map(({ target, failureSummary }) => ({
        target,
        failureSummary,
      })),
    })),
  ).toEqual([])
}
for (const [path, heading] of [
  ['/', 'Collect client content. Keep projects moving.'],
  ['/pricing', 'Simple plans. Better projects.'],
  ['/help', 'How can we help you?'],
  ['/sign-in', 'Welcome back'],
  ['/sign-up', 'Create an account'],
  ['/client/access', 'Request a project link'],
] as const) {
  test('automated accessibility: ' + path, async ({ page }) => {
    await page.goto(path)
    await expect(
      page.getByRole('heading', { name: heading, exact: true }),
    ).toBeVisible()
    await audit(page)
  })
}

test('automated accessibility: authenticated workspace', async ({ page }) => {
  await page.goto('/sign-in')
  await page.getByLabel('Email address').fill('owner@studio.example')
  await page.getByLabel('Password', { exact: true }).fill('ContentDemo!2026')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'Welcome back, Alex' }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: /Profile and settings$/ }),
  ).toBeVisible()
  await audit(page)
})
