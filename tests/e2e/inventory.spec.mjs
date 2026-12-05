import { test, expect } from '@playwright/test';

const ingredient = { id: '00d00000-0000-4000-8000-000000000001', nameEn: 'Pasta', nameSk: 'Cestoviny', canonicalUnit: 'g' };
async function open(page, role) {
  const requests = [];
  const balances = [{ ingredientId: ingredient.id, variantId: null, location: 'Pantry', unit: 'g', quantity: '10.000000', reserved: '2.000000', available: '8.000000', confidence: 'estimated', uncertainty: ['scale ± 1 g'] }];
  const batch = { id: '00d00000-0000-4000-8000-000000000002', name: 'Stock', actualYield: '4.000000', unit: 'l', preparedAt: '2026-01-01T10:00:00.000Z', source: 'Synthetic', consumeBy: null, confidence: 'unknown', uncertainty: '', status: 'available', safety: 'unverifiable', locations: [{ location: 'Freezer', storageMethod: 'freezer', quantity: '3.000000', reserved: '1.000000', available: '2.000000' }] };
  let historyVersion = 0;
  await page.route('**/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    requests.push({ path, method: request.method(), body: request.postDataJSON() });
    if (path === '/api/auth/me') {
      const locale = request.method() === 'PATCH' ? request.postDataJSON().locale : 'en';
      return route.fulfill({ json: { id: 'admin', email: 'admin@example.invalid', role, locale } });
    }
    if (path === '/api/auth/csrf') return route.fulfill({ json: { csrfToken: 'test-token' } });
    if (path === '/api/household') return route.fulfill({ json: { name: 'DALI' } });
    if (path === '/api/household/members' || path === '/api/household/accounts') return route.fulfill({ json: [] });
    if (path === '/api/household/settings') return route.fulfill({ json: { household: { kitchen: { storage: [{ name: 'Pantry', type: 'pantry' }, { name: 'Freezer', type: 'freezer' }] } } } });
    if (path === '/api/catalogue/ingredients') return route.fulfill({ json: [ingredient] });
    if (path === '/api/catalogue/variants' || path === '/api/catalogue/products') return route.fulfill({ json: [] });
    if (path === '/api/inventory/balances') return route.fulfill({ json: balances });
    if (path === '/api/inventory/events') {
      if (request.method() === 'GET') return route.fulfill({ json: [] });
      expect(request.headers()['x-csrf-token']).toBe('test-token');
      const body = request.postDataJSON();
      expect(body).toMatchObject({ ingredientId: ingredient.id, location: 'Pantry', quantity: '5.5', confidence: 'estimated', uncertainty: '± 1 g', reason: 'estimate', source: 'manual' });
      expect(body.idempotencyKey).toBeTruthy();
      return route.fulfill({ json: { id: 'event' }, status: 201 });
    }
    if (path === '/api/inventory/reservations') return route.fulfill({ json: [] });
    if (path === '/api/inventory/batches') return route.fulfill({ json: [batch] });
    if (path === `/api/inventory/batches/${batch.id}/operations`) {
      if (request.method() === 'POST') { historyVersion++; return route.fulfill({ json: batch, status: 201 }); }
      return route.fulfill({ json: [{ id: 'one', kind: 'transfer', location: 'Freezer', storageMethod: 'freezer', quantity: '3.000000', reservedDelta: '0.000000', reason: historyVersion ? 'updated history' : 'freeze', occurredAt: '2026-01-02T10:00:00.000Z' }] });
    }
    throw new Error(`Unexpected request ${path}`);
  });
  await page.goto(new URL('/inventory', process.env.E2E_BASE_URL ?? 'http://127.0.0.1:8080/').href);
  return requests;
}

test('inventory exposes uncertainty, batch history and keyboard stock entry in both languages', async ({ page }) => {
  await open(page, 'ADULT');
  let panel = page.getByRole('region', { name: 'Inventory' });
  await panel.getByLabel('Search stock').fill('pasta');
  await expect(panel.getByText('Pantry · 10.000000 g · Reserved 2.000000 · Available 8.000000')).toBeVisible();
  await expect(panel.getByText('Confidence: Estimated · Quantity is uncertain · scale ± 1 g')).toBeVisible();
  await expect(panel.getByText(/Storage safety cannot be verified/)).toBeVisible();
  await expect(panel.getByText(/Prepared at: 2026-01-01/)).toBeVisible();
  await panel.getByRole('button', { name: 'View history' }).press('Enter');
  await expect(panel.getByText(/2026-01-02.*Freezer/)).toBeVisible();
  const batchAction = panel.getByRole('heading', { name: 'Batch actions' }).locator('..');
  await batchAction.locator('select').nth(1).selectOption('Freezer');
  await batchAction.getByLabel('Quantity').fill('1');
  await batchAction.getByLabel('Reason').fill('eat');
  await batchAction.getByRole('button', { name: 'Save' }).press('Enter');
  await expect(panel.getByText(/updated history/)).toBeVisible();
  const stockForm = panel.getByRole('heading', { name: 'Add or adjust stock' }).locator('xpath=following-sibling::form[1]');
  await stockForm.locator('select').nth(1).selectOption(ingredient.id);
  await stockForm.locator('select').nth(3).selectOption('Pantry');
  await panel.getByLabel('Quantity', { exact: true }).first().fill('5,5');
  await stockForm.locator('select').nth(5).selectOption('estimated');
  await panel.getByLabel('Uncertainty', { exact: true }).first().fill('± 1 g');
  await panel.getByLabel('Reason', { exact: true }).first().fill('estimate');
  await panel.getByLabel('Source', { exact: true }).first().fill('manual');
  await panel.getByRole('button', { name: 'Save', exact: true }).first().press('Enter');
  await expect(panel.getByRole('status')).toHaveText('Saved.');
  await page.locator('header summary').click();
  await page.locator('header').getByLabel('Language').selectOption('sk');
  panel = page.getByRole('region', { name: 'Zásoby' });
  await expect(panel.getByText(/Množstvo je neisté/)).toBeVisible();
  await expect(panel.getByText(/Bezpečnosť skladovania sa nedá overiť/)).toBeVisible();
});

test('children do not see or request inventory management', async ({ page }) => {
  const requests = await open(page, 'CHILD');
  await expect(page.locator('a[href="/inventory"]')).toHaveCount(0);
  expect(requests.some(request => request.path.startsWith('/api/inventory'))).toBe(false);
});
