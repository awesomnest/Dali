import { test, expect } from '@playwright/test';

const origin = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:8080/';
const email = 'household-admin@example.invalid';
const accountEmail = 'household-adult@example.invalid';
const accountId = 'c151a4c0-f6cb-4b1f-ad06-6e9c15ef409d';

async function openWorkspace(page, role) {
  let profile = { name: 'DALI' };
  const user = { id: '00f59f8b-b764-42da-bfe8-0e16672f17db', email, role, locale: role === 'ADULT' ? 'sk' : 'en' };
  const requests = [];
  const accounts = [user];
  const roster = ['Adult A', 'Adult B', 'Child A', 'Child B', 'Child C'].map((name, index) => ({
    id: `381d3f26-9af0-46fe-b29e-3c36f6dfd11${index}`, name,
    ageGroup: index < 2 ? 'Adult' : 'Child', portionEquivalent: ['1.25', '1.25', '0.50', '0.50', '0.50'][index],
    mealParticipation: ['dinner'], dietaryConstraints: [], dietaryPreferences: [], accountId: null,
  }));
  const attendance = {
    date: '2026-12-02', meal: 'dinner', memberIds: roster.map(member => member.id), guests: [],
    peopleServed: 5, portionEquivalent: '4.00',
  };

  // These browser checks exercise the UI against the contract. API integration tests enforce server permissions.
  await page.route('**/api/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    const path = url.pathname;
    const body = request.postDataJSON();
    requests.push({ path, method });
    if (method !== 'GET') expect(request.headers()['x-csrf-token']).toBe('synthetic-csrf');
    if (path === '/api/auth/csrf') return route.fulfill({ json: { csrfToken: 'synthetic-csrf' } });
    if (path === '/api/auth/me') {
      if (method === 'PATCH') user.locale = body.locale;
      return route.fulfill({ json: user });
    }
    if (path === '/api/household') {
      if (method === 'PATCH') profile = body;
      return route.fulfill({ json: profile });
    }
    if (path === '/api/household/members') {
      if (method === 'GET') return route.fulfill({ json: roster });
      if (role === 'ADULT') expect(body).not.toHaveProperty('accountId');
      const created = { ...body, id: 'bd535c6f-c4cb-4893-9bc5-b4a57a6da68c' };
      roster.push(created);
      return route.fulfill({ json: created, status: 201 });
    }
    if (path.startsWith('/api/household/members/') && method === 'PATCH') {
      const index = roster.findIndex(member => path.endsWith(member.id));
      roster[index] = { ...roster[index], ...body };
      return route.fulfill({ json: roster[index] });
    }
    if (path === '/api/household/accounts') {
      if (method === 'GET') return route.fulfill({ json: accounts });
      expect(body).toMatchObject({ email: accountEmail, role: 'ADULT', locale: 'en' });
      const account = { id: accountId, email: body.email, role: body.role, locale: body.locale };
      accounts.push(account);
      return route.fulfill({ json: account, status: 201 });
    }
    if (path === '/api/household/attendance') {
      expect(url.searchParams.get('date')).toBe(attendance.date);
      expect(url.searchParams.get('meal')).toBe(attendance.meal);
      if (method === 'GET') return route.fulfill({ json: attendance });
      expect(body).toEqual({ memberIds: attendance.memberIds.slice(1), guests: [{ name: 'Guest A', portionEquivalent: '0.75' }] });
      return route.fulfill({ json: { ...attendance, ...body, portionEquivalent: '3.50' } });
    }
    throw new Error(`Unexpected fixture request ${method} ${path}`);
  });
  await page.goto(origin);
  return requests;
}

test('administrator edits the household and links an account via keyboard, with both locales', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openWorkspace(page, 'ADMIN');
  await expect(page.getByRole('heading', { name: 'Your household' })).toBeVisible();

  const settings = page.getByRole('region', { name: 'Household settings' });
  await settings.getByLabel('Household name').fill('Synthetic household');
  await settings.getByRole('button', { name: 'Save' }).press('Enter');
  await expect(settings.getByRole('status')).toHaveText('Saved.');

  const accounts = page.getByRole('region', { name: 'Accounts' });
  const accountsLink = page.getByRole('link', { name: 'Accounts' });
  await accountsLink.press('Enter');
  await expect(accounts.getByRole('heading', { name: 'Accounts', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  const addAccount = accounts.getByRole('button', { name: 'Add account' });
  await expect(addAccount).toBeFocused();
  expect(await addAccount.evaluate(element => getComputedStyle(element).outlineWidth)).toBe('3px');
  await page.keyboard.press('Enter');
  await expect(accounts.getByLabel('Email')).toBeFocused();
  await page.keyboard.type(accountEmail);
  await page.keyboard.press('Tab');
  await page.keyboard.type('synthetic-account-password');
  await accounts.getByRole('button', { name: 'Save' }).press('Enter');
  await expect(accounts.getByText(accountEmail)).toBeVisible();
  await expect(addAccount).toBeFocused();

  const members = page.getByRole('region', { name: 'Members' });
  await members.getByRole('button', { name: 'Edit member — Adult A' }).press('Enter');
  await expect(members.getByLabel('Member name')).toBeFocused();
  await members.getByLabel('Linked account').selectOption(accountId);
  await members.getByRole('button', { name: 'Save' }).press('Enter');
  await expect(members.getByRole('status')).toHaveText('Saved.');
  await members.getByRole('button', { name: 'Edit member — Adult A' }).press('Enter');
  await expect(members.getByLabel('Linked account')).toHaveValue(accountId);
  await members.getByRole('button', { name: 'Cancel' }).press('Enter');

  await page.locator('header').getByLabel('Language').selectOption('sk');
  await expect(page.locator('html')).toHaveAttribute('lang', 'sk');
  await expect(page.getByRole('heading', { name: 'Nastavenia domácnosti' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Členovia' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Účty' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Účasť pri jedle' })).toBeVisible();
  expect(await page.locator('html').evaluate(element => element.scrollWidth)).toBe(375);
});

test('adult can edit member profiles and save Slovak meal attendance without accessing accounts', async ({ page }) => {
  const requests = await openWorkspace(page, 'ADULT');
  await expect(page.getByRole('heading', { name: 'Vaša domácnosť' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Účty' })).toHaveCount(0);
  await expect(page.getByLabel('Názov domácnosti')).toHaveCount(0);
  const members = page.getByRole('region', { name: 'Členovia' });
  await members.getByRole('button', { name: 'Pridať člena' }).press('Enter');
  await expect(members.getByLabel('Prepojený účet')).toHaveCount(0);
  await members.getByLabel('Meno člena').fill('Synthetic new child');
  await members.getByLabel('Veková skupina').fill('Child');
  await members.getByLabel('Predvolený počet porcií receptu').fill('0,50');
  await members.getByRole('button', { name: 'Uložiť' }).press('Enter');
  await expect(members.getByText('Synthetic new child')).toBeVisible();

  const attendance = page.getByRole('region', { name: 'Účasť pri jedle' });
  await attendance.getByLabel('Dátum').fill('2026-12-02');
  await attendance.getByRole('button', { name: 'Načítať účasť' }).press('Enter');
  await expect(attendance.getByTestId('people-served')).toHaveText('5');
  await expect(attendance.getByTestId('recipe-portions')).toHaveText('4,00');
  const adult = attendance.getByRole('checkbox', { name: 'Adult A', exact: true });
  await expect(adult).toBeChecked();
  await adult.press('Space');
  await expect(adult).not.toBeChecked();
  await attendance.getByRole('button', { name: 'Pridať hosťa' }).press('Enter');
  const guestName = attendance.getByLabel('Meno hosťa');
  await expect(guestName).toBeFocused();
  await page.keyboard.type('Guest A');
  await attendance.getByLabel('Porcie receptu').fill('0,75');
  await attendance.getByRole('button', { name: 'Uložiť' }).press('Enter');
  await expect(attendance.getByRole('status')).toHaveText('Uložené.');
  await expect(attendance.getByTestId('people-served')).toHaveText('5');
  await expect(attendance.getByTestId('recipe-portions')).toHaveText('3,50');
  expect(requests.filter(request => request.path === '/api/household/accounts')).toEqual([]);
});

test('child sees the signed-in workspace without household management requests', async ({ page }) => {
  const requests = await openWorkspace(page, 'CHILD');
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Household sections' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Members' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Meal attendance' })).toHaveCount(0);
  expect(requests).toEqual([{ path: '/api/auth/me', method: 'GET' }]);
});
