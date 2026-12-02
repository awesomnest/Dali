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

test('settings complete quick setup with local-only requests, resume, and stay editable', async ({ context, page }) => {
  const base = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:8080/';
  const localOrigin = new URL(base).origin;
  const externalRequests = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === localOrigin) return route.continue();
    externalRequests.push(url.origin);
    return route.abort();
  });

  await page.goto(base);
  await page.locator('#email').fill('admin@example.invalid');
  await page.locator('#password').fill('synthetic-password-for-e2e');
  await page.locator('form button').click();
  await expect(page.getByTestId('signed-in')).toContainText('admin@example.invalid');
  if (await page.locator('html').getAttribute('lang') !== 'en') {
    await page.locator('header select').first().selectOption('en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  }

  const preferences = page.getByRole('region', { name: 'Onboarding and preferences' });
  await page.getByRole('button', { name: 'Open settings' }).press('Enter');
  const quick = preferences.getByRole('button', { name: /^(Start|Resume|Review) Quick setup$/ });
  await expect(quick).toBeVisible();
  const quickMode = await quick.innerText();
  await quick.press('Enter');
  await expect(preferences.getByRole('heading', { name: 'Food preferences' })).toBeFocused();
  await preferences.getByLabel('Preferred cuisines').fill('Synthetic cuisine');
  await preferences.getByRole('button', { name: 'Save step' }).press('Enter');
  if (!quickMode.includes('Review')) {
    await expect(preferences.getByRole('heading', { name: 'Purchasing' })).toBeFocused();
    await preferences.getByRole('button', { name: 'Skip step' }).press('Enter');
    await expect(preferences.getByRole('heading', { name: 'Kitchen and storage' })).toBeFocused();
    await preferences.getByRole('button', { name: 'Skip step' }).press('Enter');
  }
  await expect(preferences.getByRole('status')).toContainText('Setup complete.');

  await preferences.getByRole('button', { name: /^(Start|Resume|Review) Comprehensive setup$/ }).press('Enter');
  await preferences.getByRole('button', { name: 'Food preferences', exact: true }).press('Enter');
  const objective = 'Synthetic objective ' + crypto.randomUUID();
  await preferences.getByLabel('Planning objectives').fill(objective);
  await preferences.getByRole('button', { name: 'Save step' }).press('Enter');
  await expect(preferences.getByRole('heading', { name: 'Purchasing' })).toBeFocused();

  await page.reload();
  await page.getByRole('button', { name: 'Open settings' }).press('Enter');
  await preferences.getByRole('button', { name: 'Resume Comprehensive setup' }).press('Enter');
  await expect(preferences.getByRole('heading', { name: 'Purchasing' })).toBeFocused();
  await preferences.getByRole('button', { name: 'Food preferences', exact: true }).press('Enter');
  await expect(preferences.getByLabel('Planning objectives')).toHaveValue(objective);
  await preferences.getByRole('button', { name: 'Back to settings overview' }).press('Enter');
  await preferences.getByRole('button', { name: 'Edit settings · Food preferences', exact: true }).first().press('Enter');
  const edited = objective + ' edited';
  await preferences.getByLabel('Planning objectives').fill(edited);
  await preferences.getByRole('button', { name: 'Save changes' }).press('Enter');
  await expect(preferences.getByRole('status')).toHaveText('Saved');

  await page.reload();
  await page.getByRole('button', { name: 'Open settings' }).press('Enter');
  await preferences.getByRole('button', { name: 'Edit settings · Food preferences', exact: true }).first().press('Enter');
  await expect(preferences.getByLabel('Planning objectives')).toHaveValue(edited);
  await page.locator('header select').first().selectOption('sk');
  await expect(page.getByRole('heading', { name: 'Úvodné nastavenie a preferencie' })).toBeVisible();
  await expect(page.getByLabel('Ciele plánovania')).toHaveValue(edited);
  expect(externalRequests).toEqual([]);
});

test('catalogue edits and product mapping persist through the real API', async ({ page }) => {
  await page.goto(process.env.E2E_BASE_URL ?? 'http://127.0.0.1:8080/');
  await page.locator('#email').fill('admin@example.invalid');
  await page.locator('#password').fill('synthetic-password-for-e2e');
  await page.locator('form button').click();
  await expect(page.getByTestId('signed-in')).toContainText('admin@example.invalid');
  if (await page.locator('html').getAttribute('lang') !== 'en') {
    await page.locator('header select').first().selectOption('en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  }
  await page.getByRole('button', { name: 'Open catalogue' }).click();
  const panel = page.getByRole('region', { name: 'Food catalogue' });
  await panel.getByRole('button', { name: 'Choose Pasta' }).click();
  await panel.getByRole('button', { name: 'Edit', exact: true }).click();
  const correction = String(50 + Math.floor(Math.random() * 40));
  await panel.getByLabel('Piece weight (g)', { exact: true }).fill(correction);
  await panel.getByLabel('Uncertainty · Piece weight (g)').fill('synthetic estimate');
  await panel.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(panel.getByText(`${correction} · Uncertainty: synthetic estimate`)).toBeVisible();
  const product = `Synthetic pasta ${crypto.randomUUID()}`;
  const productForm = panel.getByRole('heading', { name: 'Add product' }).locator('..');
  await productForm.getByLabel('Name', { exact: true }).fill(product);
  await productForm.getByLabel('Brand').fill('Synthetic');
  await productForm.getByRole('button', { name: 'Create' }).click();
  const variant = panel.getByRole('heading', { name: 'Add package' }).locator('..');
  await variant.locator('select').nth(0).selectOption({ label: `Synthetic ${product}` });
  await variant.getByLabel('Package quantity').fill('500');
  await variant.locator('select').nth(2).selectOption({ label: 'Pasta' });
  await variant.getByLabel('I confirm this ingredient mapping.').check();
  await variant.getByRole('button', { name: 'Create' }).click();
  await expect(panel.getByText(`Synthetic ${product} · 500 g · Pasta · Confirmed`)).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Open catalogue' }).click();
  await expect(panel.getByText(`Synthetic ${product} · 500 g · Pasta · Confirmed`)).toBeVisible();
  await panel.getByRole('button', { name: 'Choose Pasta' }).click();
  await expect(panel.getByText(`${correction} · Uncertainty: synthetic estimate`)).toBeVisible();
});
