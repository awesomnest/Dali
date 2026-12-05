import { test, expect } from '@playwright/test';
async function profile(page){if (!await page.locator('header details').evaluate(el=>el.open)) await page.locator('header summary').click();}
async function navigate(page,name){await page.getByRole('navigation',{name:'Primary navigation'}).getByRole('link',{name,exact:true}).click();}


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
    await profile(page); await signOut.click();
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
  await profile(page); await page.locator('header select').first().selectOption(nextLocale);
  expect((await saveLocale).ok()).toBe(true);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', nextLocale);
  await profile(page); await signOut.click();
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
    await profile(page); await page.locator('header select').first().selectOption('en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  }

  const preferences = page.getByRole('region', { name: 'Onboarding and preferences' });
  await navigate(page,'Settings');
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
  await navigate(page,'Settings');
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
  await navigate(page,'Settings');
  await preferences.getByRole('button', { name: 'Edit settings · Food preferences', exact: true }).first().press('Enter');
  await expect(preferences.getByLabel('Planning objectives')).toHaveValue(edited);
  await profile(page); await page.locator('header select').first().selectOption('sk');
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
    await profile(page); await page.locator('header select').first().selectOption('en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  }
  await navigate(page,'Catalogue');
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
  await navigate(page,'Catalogue');
  await expect(panel.getByText(`Synthetic ${product} · 500 g · Pasta · Confirmed`)).toBeVisible();
  await panel.getByRole('button', { name: 'Choose Pasta' }).click();
  await expect(panel.getByText(`${correction} · Uncertainty: synthetic estimate`)).toBeVisible();
});

test('inventory stock and prepared batch persist through deployed API', async ({ page }) => {
  await page.goto(process.env.E2E_BASE_URL ?? 'http://127.0.0.1:8080/');
  await page.locator('#email').fill('admin@example.invalid');
  await page.locator('#password').fill('synthetic-password-for-e2e');
  await page.locator('form button').click();
  await expect(page.getByTestId('signed-in')).toContainText('admin@example.invalid');
  if (await page.locator('html').getAttribute('lang') !== 'en') {
    await profile(page); await page.locator('header select').first().selectOption('en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  }
  const suffix = Date.now().toString(36);
  const pantry = `Test pantry ${suffix}`;
  const freezer = `Test freezer ${suffix}`;
  const updated = await page.evaluate(async ({ pantry, freezer }) => {
    const response = await fetch('/api/household/settings');
    const settings = await response.json();
    const csrf = await (await fetch('/api/auth/csrf')).json();
    const storage = (name, type) => ({ name, type, capacity: '', fullness: 'available', temperature: '', seasonalNotes: '', limitations: '', preferredCategories: [] });
    const kitchen = { ...settings.household.kitchen, storage: [...settings.household.kitchen.storage, storage(pantry, 'pantry'), storage(freezer, 'freezer')] };
    const saved = await fetch('/api/household/settings/household', { method: 'PATCH', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf.csrfToken }, body: JSON.stringify({ revision: settings.revisions.household, values: { kitchen } }) });
    return saved.status;
  }, { pantry, freezer });
  expect(updated).toBe(200);
  await navigate(page,'Inventory');
  const panel = page.getByRole('region', { name: 'Inventory' });
  const stockForm = panel.getByRole('heading', { name: 'Add or adjust stock' }).locator('xpath=following-sibling::form[1]');
  await stockForm.locator('select').nth(1).selectOption({ label: 'Pasta' });
  await stockForm.locator('select').nth(3).selectOption(pantry);
  await stockForm.getByLabel('Quantity', { exact: true }).fill('100');
  await stockForm.getByLabel('Reason', { exact: true }).fill('Synthetic opening');
  await stockForm.getByLabel('Source', { exact: true }).fill('Synthetic test');
  await stockForm.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(panel.getByRole('status')).toHaveText('Saved.');
  await expect(panel.getByText(new RegExp(`${pantry}.*100\\.000000 g`))).toBeVisible();
  const batchName = `Synthetic batch ${suffix}`;
  const batchForm = panel.getByRole('heading', { name: 'Create prepared batch' }).locator('..');
  await batchForm.getByLabel('Name', { exact: true }).fill(batchName);
  await batchForm.getByLabel('Actual yield').fill('4');
  await batchForm.getByLabel('Prepared at').fill('2026-01-01T10:00');
  await batchForm.getByLabel('Source', { exact: true }).fill('Synthetic kitchen');
  await batchForm.locator('select').nth(1).selectOption(pantry);
  await batchForm.getByRole('button', { name: 'Create prepared batch' }).click();
  await expect(panel.getByText(batchName, { exact: true })).toBeVisible();
  await page.reload();
  await navigate(page,'Inventory');
  await expect(panel.getByText(new RegExp(`${pantry}.*100\\.000000 g`))).toBeVisible();
  await expect(panel.getByText(batchName, { exact: true })).toBeVisible();
  const row = panel.getByText(batchName, { exact: true }).locator('xpath=ancestor::li[1]');
  await row.getByRole('button', { name: 'View history' }).click();
  const actionForm = panel.getByRole('heading', { name: 'Batch actions' }).locator('..');
  await actionForm.locator('select').nth(0).selectOption('transfer');
  await actionForm.locator('select').nth(1).selectOption(pantry);
  await actionForm.locator('select').nth(2).selectOption(freezer);
  await actionForm.getByLabel('Quantity').fill('2');
  await actionForm.getByLabel('Reason').fill('Synthetic freezing');
  await actionForm.getByRole('button', { name: 'Save' }).click();
  await expect(panel.getByRole('status')).toHaveText('Saved.');
  await expect(row.getByText(new RegExp(`${freezer}.*2\\.000000`))).toBeVisible();
  await expect(row.getByText(/2026-01-01/)).toBeVisible();
});

test('recipe creation, scaling and saved view work through the deployed API', async ({page}) => {
  await page.goto(process.env.E2E_BASE_URL ?? 'http://127.0.0.1:8080/');
  await page.locator('#email').fill('admin@example.invalid');
  await page.locator('#password').fill('synthetic-password-for-e2e');
  await page.locator('form button').click();
  await expect(page.getByTestId('signed-in')).toContainText('admin@example.invalid');
  if (await page.locator('html').getAttribute('lang') !== 'en') {
    await profile(page); await page.locator('header select').first().selectOption('en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  }
  await navigate(page,'Recipes');
  const panel = page.getByRole('region',{name:'Recipes'});
  await panel.getByRole('button',{name:'New recipe',exact:true}).click();
  const title = `Synthetic recipe ${Date.now()}`;
  await panel.getByLabel('Title',{exact:true}).fill(title);
  await panel.getByLabel('Recipe portions').fill('2');
  await panel.getByRole('button',{name:'Add ingredient'}).click();
  await panel.getByRole('group',{name:'Ingredients'}).locator('select').first().selectOption({label:'Pasta'});
  await panel.getByLabel('Quantity',{exact:true}).fill('200');
  await panel.getByLabel('Detailed instructions',{exact:true}).fill('Cook 10 minutes.');
  await panel.getByLabel('Concise instructions',{exact:true}).fill('Cook 10 minutes.');
  await panel.getByRole('button',{name:'Save draft'}).click();
  await expect(panel.getByRole('status')).toHaveText('Saved.');
  await panel.getByLabel('Scale portions').fill('4');
  await panel.getByRole('button',{name:'Calculate'}).click();
  await expect(panel.getByText('Pasta · 400.000 g')).toBeVisible();
  await panel.getByLabel('Recipe view').selectOption('concise');
  await panel.getByRole('button',{name:'Save default view'}).click();
  await expect(panel.getByRole('status')).toHaveText('Default view saved.');
  await panel.getByLabel('Recipe view').selectOption('detailed');
  await page.reload();
  await navigate(page,'Recipes');
  await panel.getByRole('button',{name:`View ${title}`}).click();
  await expect(panel.getByLabel('Recipe view')).toHaveValue('concise');
  await expect(panel.getByText('Pasta · 200 g')).toBeVisible();
});
