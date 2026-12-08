import { expect, test } from '@playwright/test'

test('owner can sign in, navigate projects and sign out', async ({ page }) => {
  await page.goto('/sign-in')
  await page.getByLabel('Email address').fill('owner@studio.example')
  await page.getByLabel('Password', { exact: true }).fill('ContentDemo!2026')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'Welcome back, Alex' }),
  ).toBeVisible()
  const nav = page.getByRole('navigation', {
    name: 'Workspace navigation',
    exact: true,
  })
  if (await nav.isVisible()) {
    await nav.getByRole('link', { name: 'Projects', exact: true }).click()
  } else {
    await page.getByText('Workspace menu', { exact: true }).click()
    await page
      .getByRole('navigation', { name: 'Mobile workspace navigation' })
      .getByRole('link', { name: 'Projects', exact: true })
      .click()
  }
  await expect(page).toHaveURL(/\/projects$/)
  await expect(
    page.getByRole('heading', { name: 'Projects', exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: /Profile and settings$/ }).click()
  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await page
    .getByRole('dialog', { name: 'Sign out of your account?' })
    .getByRole('button', { name: 'Sign out', exact: true })
    .click()
  await expect(
    page.getByRole('heading', { name: 'Welcome back' }),
  ).toBeVisible()
})
