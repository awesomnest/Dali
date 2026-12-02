import { test, expect } from '@playwright/test';

const recipe = { id: '00000000-0000-4000-8000-000000000001', state: 'draft', version: 1, data: {
  title:'Synthetic pasta', locale:'en', source:'Synthetic source', basePortions:'2', ingredients:[{ingredientId:'00000000-0000-4000-8000-000000000002', quantity:'200', unit:'g', scaling:{mode:'linear'}, qualityHint:'', substitutions:[]}],
  instructions:{detailed:'Cook 10 minutes.',concise:'Cook 10 minutes.'}, translations:{}, timing:{active:10,total:10,rest:null,ferment:null,marinade:null,defrost:null},equipment:[],yield:'',storage:'',reheat:'',
} };
async function open(page, role = 'ADMIN', preference = 'detailed') {
  const requests = [];
  await page.route('**/api/**', async route => {
    const request = route.request(); const path = new URL(request.url()).pathname; const method = request.method();
    requests.push({path,method});
    if (path === '/api/auth/me') return route.fulfill({ json:{id:'user',email:'admin@example.invalid',role,locale:'en'} });
    if (path === '/api/auth/csrf') return route.fulfill({ json:{csrfToken:'test-token'} });
    if (path === '/api/household') return route.fulfill({ json:{name:'DALI'} });
    if (path === '/api/household/members' || path === '/api/household/accounts') return route.fulfill({ json:[] });
    if (path === '/api/catalogue/ingredients') return route.fulfill({ json:[{id:recipe.data.ingredients[0].ingredientId,nameEn:'Pasta',nameSk:'Cestoviny',canonicalUnit:'g'}] });
    if (path === '/api/recipes/view-preference') {
      if (method === 'PATCH') { expect(request.headers()['x-csrf-token']).toBe('test-token'); preference = request.postDataJSON().view; }
      return route.fulfill({json:{view:preference}});
    }
    if (path === '/api/recipes/imports') return route.fulfill({ json:[] });
    if (path === '/api/recipes') return route.fulfill({ json:[recipe] });
    if (path === `/api/recipes/${recipe.id}/scale`) return route.fulfill({json:{...recipe.data,basePortions:'4',ingredients:[{...recipe.data.ingredients[0],quantity:'400.000'}]}});
    if (path === `/api/recipes/${recipe.id}/versions/1`) return route.fulfill({json:recipe});
    throw new Error(`Unexpected request ${method} ${path}`);
  });
  await page.goto(process.env.E2E_BASE_URL ?? 'http://127.0.0.1:8080/');
  return requests;
}

test('recipes show keyboard-accessible views, scaling and saved preference in both locales', async ({page}) => {
  const requests = await open(page);
  await page.getByRole('button',{name:'Open recipes'}).press('Enter');
  const panel = page.getByRole('region',{name:'Recipes'});
  await panel.getByRole('button',{name:'View Synthetic pasta'}).press('Enter');
  await expect(panel.getByText('Cook 10 minutes.')).toBeVisible();
  await panel.getByLabel('Recipe view').selectOption('concise');
  expect(requests.filter(request=>request.path==='/api/recipes/view-preference' && request.method==='PATCH')).toHaveLength(0);
  await panel.getByRole('button',{name:'Save default view'}).press('Enter');
  await expect(panel.getByRole('status')).toHaveText('Default view saved.');
  await panel.getByLabel('Scale portions').fill('4');
  await panel.getByRole('button',{name:'Calculate'}).press('Enter');
  await expect(panel.getByText('Pasta · 400.000 g')).toBeVisible();
  await panel.getByLabel('Version', {exact:true}).fill('1');
  await panel.getByRole('button',{name:'Load version'}).press('Enter');
  await expect(panel.getByRole('button',{name:'Edit recipe'})).toBeDisabled();
  await page.locator('header').getByLabel('Language').selectOption('sk');
  await expect(page.getByRole('heading',{name:'Recepty'})).toBeVisible();
});

test('child sessions do not expose recipe management', async ({page}) => {
  const requests = await open(page,'CHILD');
  await expect(page.getByRole('button',{name:'Open recipes'})).toHaveCount(0);
  expect(requests.some(request=>request.path.startsWith('/api/recipes'))).toBe(false);
});
