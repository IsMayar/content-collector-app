import { expect, test } from '@playwright/test'

test('public metadata, pricing navigation and private indexing boundary', async ({
  page,
}) => {
  await page.goto('/pricing')
  await expect(
    page.getByRole('heading', { name: 'Simple plans. Better projects.' }),
  ).toBeVisible()
  await expect(page).toHaveTitle('Pricing | AsanShare')
  await page.getByRole('link', { name: 'Explore Solo' }).click()
  await expect(page).toHaveURL(/\/sign-up\?plan=solo$/)
  await expect(page.getByText(/review Solo in workspace Billing/)).toBeVisible()
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    'content',
    'noindex, nofollow',
  )
  await page.getByRole('link', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/sign-in\?plan=solo$/)
  await page.goto('/help')
  await expect(
    page.getByRole('heading', { name: 'How can we help you?' }),
  ).toBeVisible()
  await expect(page).toHaveTitle('Help Center | AsanShare')
  await page
    .getByRole('searchbox', { name: 'Search help topics' })
    .fill('upload')
  await expect(page.getByText('What if an upload is not ready?')).toBeVisible()
})

test('skip link moves keyboard focus into the main landmark', async ({
  page,
}) => {
  await page.goto('/pricing')
  await expect(
    page.getByRole('heading', { name: 'Simple plans. Better projects.' }),
  ).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(
    page.getByRole('link', { name: 'Skip to content' }),
  ).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('main')).toBeFocused()
})

test('legal drafts disclose operator, contact and Free-only launch', async ({
  page,
}) => {
  await page.goto('/privacy')
  await expect(
    page.getByText('Policy draft — not approved for publication'),
  ).toBeVisible()
  await expect(page.getByText(/AYAANTRIX Technologies LLC/)).toBeVisible()
  await expect(
    page.getByRole('link', { name: 'contact@ayaantrix.com' }),
  ).toHaveAttribute('href', 'mailto:contact@ayaantrix.com')
  await page
    .getByRole('main')
    .getByRole('link', { name: 'Terms of Service' })
    .click()
  await expect(page).toHaveURL(/\/terms$/)
  await expect(
    page.getByText(/Free plan is the only plan available/),
  ).toBeVisible()
  await expect(
    page.getByText('Policy draft — not approved for publication'),
  ).toBeVisible()
})
