import { test, expect } from '@playwright/test';

const mealTypeId = '00000000-0000-4000-8000-000000000004';
const recipe = { id: '00000000-0000-4000-8000-000000000001', state: 'draft', version: 1, data: {
  title:'Synthetic pasta', locale:'en', source:'Synthetic source', basePortions:'2', ingredients:[{ingredientId:'00000000-0000-4000-8000-000000000002', quantity:'200', unit:'g', scaling:{mode:'linear'}, qualityHint:'', substitutions:[]}],
  instructions:{detailed:'Cook 10 minutes.',concise:'Cook 10 minutes.'}, translations:{}, timing:{active:10,total:10,rest:null,ferment:null,marinade:null,defrost:null},equipment:[],yield:'',storage:'',reheat:'',
} };
async function open(page, role = 'ADMIN', preference = 'detailed') {
  const requests = []; const entries = [recipe];
  await page.route('**/api/**', async route => {
    const request = route.request(); const path = new URL(request.url()).pathname; const method = request.method();
    requests.push({path,method});
    if (path === '/api/auth/me') return route.fulfill({ json:{id:'user',email:'admin@example.invalid',role,locale:'en'} });
    if (path === '/api/auth/csrf') return route.fulfill({ json:{csrfToken:'test-token'} });
    if (path === '/api/household') return route.fulfill({ json:{name:'DALI'} });
    if (path === '/api/household/members' || path === '/api/household/accounts') return route.fulfill({ json:[] });
    if (path === '/api/plans/meal-types' && method === 'GET') return route.fulfill({ json:{revision:1,types:[{id:mealTypeId,name:'Dinner',mode:'scheduled'}]} });
    if (path === '/api/catalogue/ingredients') return route.fulfill({ json:[{id:recipe.data.ingredients[0].ingredientId,nameEn:'Pasta',nameSk:'Cestoviny',canonicalUnit:'g'}] });
    if (path === '/api/recipes/view-preference') {
      if (method === 'PATCH') { expect(request.headers()['x-csrf-token']).toBe('test-token'); preference = request.postDataJSON().view; }
      return route.fulfill({json:{view:preference}});
    }
    if (path === '/api/recipes/imports') return route.fulfill({ json:[] });
    if (path === '/api/recipes') {
      if (method === 'POST') {
        expect(request.headers()['x-csrf-token']).toBe('test-token');
        const data = request.postDataJSON();
        expect(data).toMatchObject({ title: 'Synthetic soup', cuisine:'Italian', mealTypeIds:[mealTypeId], basePortions: '2', timing: { active: null }, ingredients: [{ ingredientId: recipe.data.ingredients[0].ingredientId, quantity: '0.5', unit: 'g' }] });
        const added = { id: '00000000-0000-4000-8000-000000000003', state: 'draft', version: 1, data };
        entries.push(added);
        return route.fulfill({ json: added, status: 201 });
      }
      return route.fulfill({ json: entries });
    }
    if (path === `/api/recipes/${recipe.id}/scale`) return route.fulfill({json:{...recipe.data,basePortions:'4',ingredients:[{...recipe.data.ingredients[0],quantity:'400.000'}]}});
    if (path === `/api/recipes/${recipe.id}/versions/1`) return route.fulfill({json:recipe});
    throw new Error(`Unexpected request ${method} ${path}`);
  });
  await page.goto(new URL('/recipes', process.env.E2E_BASE_URL ?? 'http://127.0.0.1:8080/').href);
  return requests;
}

test('recipes show keyboard-accessible views, scaling and saved preference in both locales', async ({page}) => {
  const requests = await open(page);
  const panel = page.getByRole('region',{name:'Recipes'});
  await panel.getByLabel('Search recipes').fill('pasta');
  await expect(panel.getByRole('button',{name:'View Synthetic pasta'})).toBeVisible();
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
  await page.locator('header summary').click();
  await page.locator('header').getByLabel('Language').selectOption('sk');
  await expect(page.getByRole('heading',{name:'Recepty'})).toBeVisible();
});

test('child sessions do not expose recipe management', async ({page}) => {
  const requests = await open(page,'CHILD');
  await expect(page.locator('a[href="/recipes"]')).toHaveCount(0);
  expect(requests.some(request=>request.path.startsWith('/api/recipes'))).toBe(false);
});


test('creates a recipe with an ingredient and cleared optional time by keyboard', async ({page}) => {
  await open(page);
  const panel = page.getByRole('region',{name:'Recipes'});
  await expect(panel.getByRole('button',{name:'View Synthetic pasta'})).toBeVisible();
  await panel.getByRole('button',{name:'New recipe',exact:true}).press('Enter');
  await expect(panel.getByLabel('Title',{exact:true})).toBeFocused();
  await panel.getByLabel('Title',{exact:true}).fill('Synthetic soup');
  await panel.getByLabel('Cuisine',{exact:true}).fill('Italian');
  await panel.getByLabel('Dinner',{exact:true}).check();
  await panel.getByLabel('Recipe portions').fill('2');
  await panel.getByRole('button',{name:'Add ingredient'}).press('Enter');
  await panel.getByRole('group',{name:'Ingredients'}).locator('select').first().selectOption(recipe.data.ingredients[0].ingredientId);
  await panel.getByLabel('Quantity',{exact:true}).fill('0,5');
  await panel.getByLabel('Detailed instructions',{exact:true}).fill('Cook 10 minutes.');
  await panel.getByLabel('Concise instructions',{exact:true}).fill('Cook 10 minutes.');
  await panel.getByLabel('Active',{exact:true}).fill('12');
  await panel.getByLabel('Active',{exact:true}).fill('');
  await panel.getByRole('button',{name:'Save draft'}).press('Enter');
  await expect(panel.getByRole('status')).toHaveText('Saved.');
  await expect(panel.getByRole('button',{name:'View Synthetic soup'})).toBeVisible();
});
