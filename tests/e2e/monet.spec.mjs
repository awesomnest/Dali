import { test, expect } from '@playwright/test';

async function open(page, role) {
  const requests = [];
  await page.route('**/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    requests.push(path);
    if (path === '/api/auth/me') return route.fulfill({ json: {id:'synthetic-user',email:'synthetic@example.invalid',role,locale:'en'} });
    if (path === '/api/auth/csrf') return route.fulfill({ json: {csrfToken:'synthetic-csrf'} });
    if (path === '/api/household') return route.fulfill({ json: {name:'Synthetic household'} });
    if (path === '/api/household/members' || path === '/api/household/accounts') return route.fulfill({ json: [] });
    if (path === '/api/monet/status') return route.fulfill({ json: {
      state:'unsupported',pinnedRevision:'synthetic',reason:'Service contract unavailable',
      capabilities:{catalogue:false,purchases:false,prices:false,offers:false,coverage:false},
    } });
    throw new Error(`Unexpected request: ${path}`);
  });
  await page.goto(process.env.E2E_BASE_URL ?? 'http://127.0.0.1:8080/');
  return requests;
}

test('admin reviews unavailable MONET capabilities in both languages by keyboard', async ({page}) => {
  const requests = await open(page, 'ADMIN');
  await page.getByRole('button',{name:'Open MONET connection'}).press('Enter');
  const panel = page.getByRole('region',{name:'MONET connection'});
  await expect(panel.getByText('Service contract unavailable')).toBeVisible();
  await expect(panel.getByText('Purchase import: Unavailable')).toBeVisible();
  await expect(panel.getByText('Your DALI catalogue, inventory, and recipes remain available without MONET.')).toBeVisible();
  await page.locator('header').getByLabel('Language').selectOption('sk');
  await expect(page.getByRole('region',{name:'Pripojenie MONET'}).getByText('Import nákupov: Nedostupné')).toBeVisible();
  expect(requests.filter(path=>path==='/api/monet/status')).toHaveLength(1);
});

test('child session cannot request or see MONET status', async ({page}) => {
  const requests = await open(page, 'CHILD');
  await expect(page.getByRole('button',{name:'Open MONET connection'})).toHaveCount(0);
  expect(requests).not.toContain('/api/monet/status');
});
