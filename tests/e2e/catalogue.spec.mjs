import { test, expect } from '@playwright/test';

const pasta = { id: '00000000-0000-4000-8000-000000000001', nameEn: 'Pasta', nameSk: 'Cestoviny', aliasesEn: ['noodles'], aliasesSk: ['cestoviny'], category: 'pantry', canonicalUnit: 'g', shelfLife: '', seasonality: '', storage: '', substitutions: [], conversions: { pieceWeightGrams: { value: '55', uncertainty: '5 g' } } };

async function open(page, role) {
  const requests = [];
  await page.route('**/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    requests.push(path);
    if (path === '/api/auth/me') return route.fulfill({ json: { id: 'admin', email: 'admin@example.invalid', role, locale: request.method() === 'PATCH' ? request.postDataJSON().locale : 'en' } });
    if (path === '/api/auth/csrf') return route.fulfill({ json: { csrfToken: 'test-token' } });
    if (path === '/api/household') return route.fulfill({ json: { name: 'DALI' } });
    if (path === '/api/household/members' || path === '/api/household/accounts') return route.fulfill({ json: [] });
    if (path === '/api/catalogue/ingredients') {
      if (request.method() === 'GET') return route.fulfill({ json: [pasta] });
      return route.fulfill({ json: { ...pasta, ...request.postDataJSON() }, status: 201 });
    }
    if (path === `/api/catalogue/ingredients/${pasta.id}` && request.method() === 'PATCH') {
      expect(request.headers()['x-csrf-token']).toBe('test-token');
      expect(request.postDataJSON().conversions.pieceWeightGrams).toEqual({ value: '60', uncertainty: '3 g' });
      return route.fulfill({ json: { ...pasta, ...request.postDataJSON() } });
    }
    if (['/api/catalogue/products', '/api/catalogue/variants', '/api/catalogue/candidates'].includes(path)) return route.fulfill({ json: [] });
    throw new Error(`Unexpected request ${path}`);
  });
  await page.goto(process.env.E2E_BASE_URL ?? 'http://127.0.0.1:8080/');
  return requests;
}

test('catalogue keyboard navigation, bilingual search and approximate corrections', async ({ page }) => {
  await open(page, 'ADMIN');
  await page.getByRole('button', { name: 'Open catalogue' }).press('Enter');
  const panel = page.getByRole('region', { name: 'Food catalogue' });
  await panel.getByLabel('Search ingredients').fill('cestoviny');
  await panel.getByRole('button', { name: 'Search', exact: true }).press('Enter');
  await panel.getByRole('button', { name: 'Choose Pasta' }).press('Enter');
  await expect(panel.getByText('55 · Uncertainty: 5 g')).toBeVisible();
  await panel.getByRole('button', { name: 'Edit', exact: true }).press('Enter');
  await expect(panel.getByLabel('English name')).toBeFocused();
  await panel.getByLabel('Piece weight (g)', { exact: true }).fill('60');
  await panel.getByLabel('Uncertainty · Piece weight (g)').fill('3 g');
  await page.locator('header').getByLabel('Language').selectOption('sk');
  await expect(page.getByRole('heading', { name: 'Katalóg potravín' })).toBeVisible();
  const slovakPanel = page.getByRole('region', { name: 'Katalóg potravín' });
  await expect(slovakPanel.getByLabel('Hmotnosť kusa (g)', { exact: true })).toHaveValue('60');
  await slovakPanel.getByRole('button', { name: 'Uložiť', exact: true }).press('Enter');
  await expect(slovakPanel.getByRole('status')).toHaveText('Uložené.');
});

test('child sessions do not expose catalogue controls or load catalogue data', async ({ page }) => {
  const requests = await open(page, 'CHILD');
  await expect(page.getByRole('button', { name: 'Open catalogue' })).toHaveCount(0);
  expect(requests.some(path => path.startsWith('/api/catalogue'))).toBe(false);
});
