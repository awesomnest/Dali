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

test('admin configures MONET, grants consent, and sees revoked access in both locales', async ({page}) => {
  const writes = []; let state = 'disconnected'; let consent = false; let pages = 0;
  await page.route('**/api/**', async route => {
    const request = route.request(); const path = new URL(request.url()).pathname; const method = request.method();
    if (method !== 'GET') writes.push({path,body:request.postDataJSON(),csrf:request.headers()['x-csrf-token']});
    if (path === '/api/auth/me') return route.fulfill({json:{id:'synthetic-user',email:'synthetic@example.invalid',role:'ADMIN',locale:'en'}});
    if (path === '/api/auth/csrf') return route.fulfill({json:{csrfToken:'synthetic-csrf'}});
    if (path === '/api/household') return route.fulfill({json:{name:'Synthetic household'}});
    if (path === '/api/household/members' || path === '/api/household/accounts') return route.fulfill({json:[]});
    if (path === '/api/monet/status') return route.fulfill({json:{state,pinnedRevision:'synthetic',capabilities:{catalogue:false,purchases:false,prices:false,offers:false}}});
    if (path === '/api/monet/schedule') return route.fulfill({json:method==='GET'?{enabled:false,intervalMinutes:60}:{ok:true}});
    if (path === '/api/monet/rebootstrap') return route.fulfill({json:{ok:true}});
    if (path === '/api/privacy/consents') return route.fulfill({json:[{scope:'monet',enabled:consent}]});
    if (path === '/api/privacy/consents/monet') { consent = request.postDataJSON().enabled; return route.fulfill({json:{ok:true}}); }
    if (path === '/api/monet/connection') { state = 'configured'; return route.fulfill({json:{ok:true}}); }
    if (path === '/api/monet/test') return route.fulfill({json:{state:'revoked'}});
    if (path === '/api/monet/sync') return route.fulfill({json:{count:1,hasMore:++pages === 1}});
    if (path === '/api/monet/review' || path === '/api/catalogue/ingredients' || path === '/api/inventory/options') return route.fulfill({json:[]});
    if (path === '/api/monet/disconnect') { state = 'disconnected'; return route.fulfill({json:{ok:true}}); }
    throw new Error(`Unexpected request: ${path}`);
  });
  await page.goto(process.env.E2E_BASE_URL ?? 'http://127.0.0.1:8080/');
  await page.getByRole('button',{name:'Open MONET connection'}).press('Enter');
  const panel = page.getByRole('region',{name:'MONET connection'});
  await panel.getByLabel('Allow MONET connection and food data access').check();
  await panel.getByRole('button',{name:'Save permission'}).press('Enter');
  await expect(panel.getByText('Permission saved.')).toBeVisible();
  await panel.getByLabel('MONET server URL').fill('https://monet.example.invalid');
  await panel.getByLabel('Read-only service token').fill('synthetic-service-token');
  await panel.getByRole('button',{name:'Save connection'}).press('Enter');
  await expect(panel.getByLabel('Read-only service token')).toHaveValue('');
  await panel.getByLabel('Enable automatic sync').check();
  await panel.getByLabel('Interval in minutes (15–1440)').fill('30');
  await panel.getByRole('button',{name:'Save schedule'}).press('Enter');
  await expect(panel.getByText('Schedule saved.')).toBeVisible();
  await expect(panel.getByRole('button',{name:'Restart synchronization'})).toBeDisabled();
  await panel.getByLabel('I understand and want to restart synchronization.').check();
  await panel.getByRole('button',{name:'Restart synchronization'}).press('Enter');
  await expect(panel.getByText('Synchronization cursors reset. Sync again to reload data.')).toBeVisible();
  await panel.getByRole('button',{name:'Sync purchases'}).press('Enter');
  await expect(panel.getByText('Sync completed.')).toBeVisible();
  await panel.getByRole('button',{name:'Test connection'}).press('Enter');
  await expect(panel.getByText('Access revoked')).toBeVisible();
  await page.locator('header').getByLabel('Language').selectOption('sk');
  await expect(page.getByRole('button',{name:'Odpojiť'})).toBeVisible();
  await expect(page.getByRole('region',{name:'Pripojenie MONET'}).getByRole('heading',{name:'Automatická synchronizácia'})).toBeVisible();
  await page.getByRole('button',{name:'Odpojiť'}).press('Enter');
  expect(writes.every(write => write.csrf === 'synthetic-csrf')).toBe(true);
  expect(writes.find(write => write.path === '/api/monet/schedule')?.body).toEqual({enabled:true,intervalMinutes:30});
  expect(writes.find(write => write.path === '/api/monet/rebootstrap')?.body).toEqual({confirmed:true});
  expect(writes.find(write => write.path === '/api/privacy/consents/monet')?.body).toEqual({enabled:true});
  expect(writes.find(write => write.path === '/api/monet/connection')?.body).toEqual({origin:'https://monet.example.invalid',secret:'synthetic-service-token',approveLocal:false});
});

test('admin syncs and confirms a catalogue mapping with keyboard', async ({page}) => {
  const writes = []; let catalogueCalls = 0;
  const productId = '00000000-0000-4000-8000-000000000001';
  const ingredientId = '00000000-0000-4000-8000-000000000002';
  await page.route('**/api/**', async route => {
    const request = route.request(); const path = new URL(request.url()).pathname; const method = request.method();
    if (method !== 'GET') writes.push({path,body:request.postDataJSON(),csrf:request.headers()['x-csrf-token']});
    if (path === '/api/auth/me') return route.fulfill({json:{id:'synthetic-user',email:'synthetic@example.invalid',role:'ADMIN',locale:'en'}});
    if (path === '/api/auth/csrf') return route.fulfill({json:{csrfToken:'synthetic-csrf'}});
    if (path === '/api/household') return route.fulfill({json:{name:'Synthetic household'}});
    if (path === '/api/household/members' || path === '/api/household/accounts') return route.fulfill({json:[]});
    if (path === '/api/monet/status') return route.fulfill({json:{state:'configured',pinnedRevision:'synthetic',capabilities:{catalogue:false,purchases:false,prices:false,offers:false}}});
    if (path === '/api/monet/schedule') return route.fulfill({json:{enabled:false,intervalMinutes:60}});
    if (path === '/api/privacy/consents') return route.fulfill({json:[{scope:'monet',enabled:true}]});
    if (path === '/api/monet/catalogue/sync') return route.fulfill({json:{count:1,hasMore:catalogueCalls++ === 0}});
    if (path === '/api/monet/catalogue/review') return route.fulfill({json:[{productId,data:{name:'Pasta',brand:'Example',category:{nameEn:'Food',nameSk:'Jedlo'}},ingredientId:null,variantId:null},{productId:'00000000-0000-4000-8000-000000000003',data:{name:'Unverified',brand:null,category:{nameEn:'Food',nameSk:'Jedlo'}},ingredientId:null,variantId:null,recoveryPending:true}]});
    if (path === '/api/catalogue/ingredients') return route.fulfill({json:[{id:ingredientId,nameEn:'Pasta',nameSk:'Cestoviny'}]});
    if (path === `/api/monet/catalogue/${productId}/confirm`) return route.fulfill({json:{ok:true}});
    throw new Error(`Unexpected request: ${path}`);
  });
  await page.goto(process.env.E2E_BASE_URL ?? 'http://127.0.0.1:8080/');
  await page.getByRole('button',{name:'Open MONET connection'}).press('Enter');
  const panel = page.getByRole('region',{name:'MONET connection'});
  await panel.getByRole('button',{name:'Sync catalogue'}).press('Enter');
  await expect(panel.getByRole('heading',{name:'Review catalogue mappings'})).toBeVisible();
  const pasta = panel.locator('article').filter({hasText:'Example'});
  const unverified = panel.locator('article').filter({hasText:'Unverified'});
  await expect(unverified.getByText('Not yet verified after restart; sync and review before confirming.')).toBeVisible();
  await expect(unverified.getByRole('button',{name:'Confirm mapping'})).toBeDisabled();
  await pasta.getByLabel('Ingredient').selectOption(ingredientId);
  await pasta.getByRole('button',{name:'Confirm mapping'}).press('Enter');
  await expect(panel.getByText('Mapping confirmed.')).toBeVisible();
  await page.locator('header').getByLabel('Language').selectOption('sk');
  await expect(page.getByRole('heading',{name:'Skontrolovať priradenia katalógu'})).toBeVisible();
  expect(writes.filter(write=>write.path==='/api/monet/catalogue/sync')).toHaveLength(2);
  expect(writes.find(write=>write.path.endsWith('/confirm'))?.body).toEqual({ingredientId,variantId:null,confirmed:true});
  expect(writes.every(write=>write.csrf==='synthetic-csrf')).toBe(true);
});

test('admin explicitly links a reviewed local purchase', async ({page}) => {
  const lineId='00000000-0000-4000-8000-000000000001', ingredientId='00000000-0000-4000-8000-000000000002', eventId='00000000-0000-4000-8000-000000000003'; let linked=false; let body;
  await page.route('**/api/**', async route => {
    const request=route.request(), path=new URL(request.url()).pathname;
    if(path==='/api/auth/me')return route.fulfill({json:{id:'u',email:'synthetic@example.invalid',role:'ADMIN',locale:'en'}});
    if(path==='/api/auth/csrf')return route.fulfill({json:{csrfToken:'test-token'}});
    if(path==='/api/household')return route.fulfill({json:{name:'Household'}});
    if(['/api/household/members','/api/household/accounts','/api/inventory/options'].includes(path))return route.fulfill({json:[]});
    if(path==='/api/monet/status')return route.fulfill({json:{state:'configured',pinnedRevision:'x',capabilities:{catalogue:false,purchases:false,prices:false,offers:false}}});
    if(path==='/api/privacy/consents')return route.fulfill({json:[{scope:'monet',enabled:true}]});
    if(path==='/api/monet/schedule')return route.fulfill({json:{enabled:false,intervalMinutes:60}});
    if(path==='/api/catalogue/ingredients')return route.fulfill({json:[{id:ingredientId,nameEn:'Pasta',nameSk:'Cestoviny'}]});
    if(path==='/api/monet/review')return route.fulfill({json:linked?[]:[{lineId,version:1,productId:'synthetic',variantId:null,quantity:'1',unit:'KG',purchaseDate:'2026-12-01',merchantLabel:'Store',reason:'unmapped'}]});
    if(path===`/api/monet/review/${lineId}/candidates`)return route.fulfill({json:[{id:eventId,ingredientId,variantId:null,location:'Pantry',unit:'g',quantity:'1000',reason:'purchase',createdAt:'2026-12-01'}]});
    if(path===`/api/monet/review/${lineId}/link`) {body=request.postDataJSON();expect(request.headers()['x-csrf-token']).toBe('test-token');linked=true;return route.fulfill({json:{ok:true}});}
    throw new Error(`Unexpected request: ${path}`);
  });
  await page.goto(process.env.E2E_BASE_URL ?? 'http://127.0.0.1:8080/');
  await page.getByRole('button',{name:'Open MONET connection'}).press('Enter');
  const panel=page.getByRole('region',{name:'MONET connection'});
  await panel.getByRole('button',{name:'Review purchases'}).press('Enter');
  await panel.getByRole('button',{name:'Find local purchases'}).press('Enter');
  await expect(panel.getByText('Check the item, quantity, store and date before linking. Store and product details may be missing.')).toBeVisible();
  await panel.getByLabel('Local purchase').selectOption(eventId);
  await panel.getByRole('button',{name:'Confirm link'}).press('Enter');
  await expect(panel.getByText('Purchase linked.')).toBeVisible();
  expect(body).toEqual({eventId,confirmed:true});
});
