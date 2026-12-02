import { test, expect } from '@playwright/test';

test('login, persist locale and logout through the deployed web endpoint', async ({ page, context }) => {
  await page.goto(process.env.E2E_BASE_URL ?? 'http://127.0.0.1:8080/');
  const signOut = page.getByRole('button', { name: /^(Sign out|Odhlásiť sa)$/ });
  const signedIn = page.getByTestId('signed-in');
  if (process.env.DALI_E2E_CLAIM_CODE) {
    await page.locator('#claim-code').fill(process.env.DALI_E2E_CLAIM_CODE);
    await page.locator('#claim-email').fill('admin@example.invalid');
    await page.locator('#claim-password').fill('synthetic-password-for-e2e');
    await page.getByRole('button', {name:'Claim this server'}).click();
    await expect(signedIn).toContainText('admin@example.invalid');
    await signOut.click();
  }
  await page.locator('#email').fill('admin@example.invalid');
  await page.locator('#password').fill('synthetic-password-for-e2e');
  await page.locator('form button').click();
  await expect(signedIn).toContainText('admin@example.invalid');
  const cookies = await context.cookies();
  for (const name of ['dali_session', 'dali_refresh', 'dali_csrf']) {
    const cookie = cookies.find(item => item.name === name);
    expect(cookie).toMatchObject({secure: process.env.DALI_E2E_SECURE_COOKIES !== 'false', httpOnly: true, sameSite: 'Strict'});
  }
  const saveLocale = page.waitForResponse(response =>
    new URL(response.url()).pathname === '/api/auth/me' && response.request().method() === 'PATCH');
  const nextLocale = await page.locator('html').getAttribute('lang') === 'sk' ? 'en' : 'sk';
  await page.locator('select').first().selectOption(nextLocale);
  expect((await saveLocale).ok()).toBe(true);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', nextLocale);
  await signOut.click();
  await expect(page.locator('#email')).toBeVisible();
});
